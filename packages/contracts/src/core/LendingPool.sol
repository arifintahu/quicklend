// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Ownable2Step } from "@openzeppelin/contracts/access/Ownable2Step.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { IERC20Metadata } from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { FixedPointMathLib } from "solady/utils/FixedPointMathLib.sol";

import { qToken } from "../tokens/qToken.sol";
import { InterestRateModel } from "./InterestRateModel.sol";
import { IPriceOracle } from "../interfaces/IPriceOracle.sol";
import { ILendingPool } from "../interfaces/ILendingPool.sol";

/**
 * @title LendingPool
 * @notice Over-collateralized lending pool. Suppliers receive qToken shares whose underlying
 *         value grows as borrowers pay interest; borrowers carry scaled debt shares against a
 *         global borrow index.
 * @dev Rounding always favors the protocol: supply shares and repaid debt shares round down,
 *      withdraw shares and borrow debt shares round up, and debt balances round up.
 *      Accounting invariant (per asset, up to rounding dust):
 *      cash + totalBorrowed == totalSupplied + totalReserves.
 */
contract LendingPool is ReentrancyGuard, Ownable2Step, Pausable, ILendingPool {
    using SafeERC20 for IERC20;
    using FixedPointMathLib for uint256;

    // Constants
    uint256 public constant CLOSE_FACTOR = 0.5e18; // 50% max liquidation per tx
    /// @notice Below this health factor a position may be closed in full, so small or deeply
    ///         underwater positions cannot linger as bad debt.
    uint256 public constant FULL_LIQUIDATION_HF = 0.95e18;
    uint256 public constant MAX_LIQ_BONUS = 0.2e18; // 20% max liquidation bonus
    uint256 public constant MAX_MARKETS = 20; // bounds the per-account health loop
    uint256 public constant ORACLE_TIMELOCK = 48 hours;
    uint256 private constant WAD = 1e18;
    uint256 private constant SECONDS_PER_YEAR = 365 days;

    // State Variables
    mapping(address => Market) public markets; // asset -> Market
    mapping(address => mapping(address => uint256)) public userBorrowShares; // asset -> user -> scaled debt
    mapping(address => mapping(address => bool)) public userCollateralEnabled; // asset -> user -> isCollateral
    mapping(address => bool) public isRegisteredQToken;
    mapping(address => uint256) public totalBorrowShares; // asset -> sum of userBorrowShares
    mapping(address => uint256) public totalReserves; // asset -> protocol share of interest
    mapping(address => uint8) private _assetDecimals;
    address[] public marketList;

    IPriceOracle public oracle;
    address public pendingOracle;
    uint256 public oracleUpdateInitiated;

    /// @notice Per-market limits set by the owner. Caps are in underlying units; 0 means no cap.
    mapping(address => MarketConfig) public marketConfig;

    error NoDebt();
    error RenounceDisabled();

    constructor(address _oracle) Ownable(msg.sender) {
        if (_oracle == address(0)) revert ZeroAddress();
        oracle = IPriceOracle(_oracle);
    }

    // --- Admin Functions ---

    /// @inheritdoc ILendingPool
    function initMarket(
        address asset,
        address _irModel,
        uint256 _ltv,
        uint256 _liqThreshold,
        uint256 _liqBonus,
        string memory _name,
        string memory _symbol
    ) external onlyOwner {
        if (asset == address(0) || _irModel == address(0)) revert ZeroAddress();
        if (_ltv > _liqThreshold) revert InvalidLTV();
        if (_liqThreshold >= WAD) revert InvalidThreshold();
        if (_liqBonus > MAX_LIQ_BONUS) revert InvalidBonus();
        // Seizing collateral worth debt * (1 + bonus) must leave the position healthier, not worse.
        if (_liqThreshold.mulWad(WAD + _liqBonus) >= WAD) revert InvalidBonus();
        if (markets[asset].isListed) revert MarketAlreadyListed();
        if (marketList.length >= MAX_MARKETS) revert MaxMarketsReached();

        // Fail fast if the oracle cannot price the asset.
        _getValidatedPrice(asset);

        qToken newQToken = new qToken(_name, _symbol, asset, address(this));
        _assetDecimals[asset] = IERC20Metadata(asset).decimals();

        markets[asset] = Market({
            isListed: true,
            ltv: _ltv,
            liqThreshold: _liqThreshold,
            liqBonus: _liqBonus,
            interestRateModel: InterestRateModel(_irModel),
            qTokenAddress: newQToken,
            totalSupplied: 0,
            totalBorrowed: 0,
            borrowIndex: WAD,
            lastUpdateTimestamp: block.timestamp
        });

        isRegisteredQToken[address(newQToken)] = true;
        marketList.push(asset);
        emit MarketInitialized(asset, address(newQToken));
    }

    /// @inheritdoc ILendingPool
    function withdrawReserves(address asset, uint256 amount, address to) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        if (amount == 0) revert AmountZero();
        if (!markets[asset].isListed) revert MarketNotListed();

        _accrueInterest(asset);
        if (amount > totalReserves[asset]) revert InsufficientReserves();
        totalReserves[asset] -= amount;

        IERC20(asset).safeTransfer(to, amount);
        emit ReservesWithdrawn(asset, to, amount);
    }

    /// @inheritdoc ILendingPool
    function setMarketCaps(address asset, uint256 supplyCap, uint256 borrowCap) external onlyOwner {
        if (!markets[asset].isListed) revert MarketNotListed();
        marketConfig[asset].supplyCap = supplyCap;
        marketConfig[asset].borrowCap = borrowCap;
        emit MarketCapsUpdated(asset, supplyCap, borrowCap);
    }

    /// @inheritdoc ILendingPool
    function setBorrowFrozen(address asset, bool frozen) external onlyOwner {
        if (!markets[asset].isListed) revert MarketNotListed();
        marketConfig[asset].borrowFrozen = frozen;
        emit BorrowFrozenUpdated(asset, frozen);
    }

    // --- Core Interaction Functions ---

    /// @inheritdoc ILendingPool
    function setUserUseReserveAsCollateral(address asset, bool useAsCollateral) external nonReentrant {
        if (!markets[asset].isListed) revert MarketNotListed();
        if (useAsCollateral == userCollateralEnabled[asset][msg.sender]) return;

        userCollateralEnabled[asset][msg.sender] = useAsCollateral;

        if (useAsCollateral) {
            emit ReserveUsedAsCollateralEnabled(asset, msg.sender);
        } else {
            _accrueAllUserMarkets(msg.sender);
            if (_calculateHealth(msg.sender, true) < WAD) revert HealthFactorTooLow();
            emit ReserveUsedAsCollateralDisabled(asset, msg.sender);
        }
    }

    /// @inheritdoc ILendingPool
    function supply(address asset, uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert AmountZero();
        Market storage market = markets[asset];
        if (!market.isListed) revert MarketNotListed();

        _accrueInterest(asset);

        // Credit what actually arrived (fee-on-transfer safe).
        uint256 balanceBefore = IERC20(asset).balanceOf(address(this));
        IERC20(asset).safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = IERC20(asset).balanceOf(address(this)) - balanceBefore;

        uint256 shares = _toShares(market, received, false);
        if (shares == 0) revert AmountTooSmall();

        qToken q = market.qTokenAddress;
        if (q.balanceOf(msg.sender) == 0 && !userCollateralEnabled[asset][msg.sender]) {
            userCollateralEnabled[asset][msg.sender] = true;
            emit ReserveUsedAsCollateralEnabled(asset, msg.sender);
        }

        market.totalSupplied += received;
        uint256 supplyCap = marketConfig[asset].supplyCap;
        if (supplyCap != 0 && market.totalSupplied > supplyCap) revert SupplyCapExceeded();
        q.mint(msg.sender, shares);

        emit Supply(asset, msg.sender, received);
    }

    /// @inheritdoc ILendingPool
    function withdraw(address asset, uint256 amount) external nonReentrant {
        if (amount == 0) revert AmountZero();
        Market storage market = markets[asset];
        if (!market.isListed) revert MarketNotListed();
        // During a pause only accounts without debt may withdraw: their exit needs no price, so a
        // mispriced feed (often the reason for pausing) cannot be used to pull out collateral.
        if (paused() && _hasDebt(msg.sender)) revert EnforcedPause();

        _accrueInterest(asset);

        qToken q = market.qTokenAddress;
        uint256 shares;
        if (amount == type(uint256).max) {
            shares = q.balanceOf(msg.sender);
            if (shares == 0) revert AmountZero();
            amount = _toAssets(market, shares, false);
            if (amount == 0) revert AmountTooSmall();
        } else {
            shares = _toShares(market, amount, true);
        }

        // burn reverts if the caller holds fewer shares than required
        q.burn(msg.sender, shares);
        market.totalSupplied -= amount;

        if (userCollateralEnabled[asset][msg.sender]) {
            _accrueAllUserMarkets(msg.sender);
            if (_calculateHealth(msg.sender, true) < WAD) revert HealthFactorTooLow();
        }

        IERC20(asset).safeTransfer(msg.sender, amount);
        emit Withdraw(asset, msg.sender, amount);
    }

    /// @inheritdoc ILendingPool
    function borrow(address asset, uint256 amount) external nonReentrant whenNotPaused {
        if (amount == 0) revert AmountZero();
        Market storage market = markets[asset];
        if (!market.isListed) revert MarketNotListed();
        if (marketConfig[asset].borrowFrozen) revert BorrowIsFrozen();

        _accrueInterest(asset);

        uint256 shares = amount.divWadUp(market.borrowIndex);
        userBorrowShares[asset][msg.sender] += shares;
        totalBorrowShares[asset] += shares;
        _syncTotalBorrowed(asset, market);
        uint256 borrowCap = marketConfig[asset].borrowCap;
        if (borrowCap != 0 && market.totalBorrowed > borrowCap) revert BorrowCapExceeded();

        _accrueAllUserMarkets(msg.sender);
        if (_calculateHealth(msg.sender, true) < WAD) revert HealthFactorTooLow();

        IERC20(asset).safeTransfer(msg.sender, amount);
        emit Borrow(asset, msg.sender, amount);
    }

    /// @inheritdoc ILendingPool
    function repay(address asset, uint256 amount) external nonReentrant {
        if (amount == 0) revert AmountZero();
        Market storage market = markets[asset];
        if (!market.isListed) revert MarketNotListed();

        _accrueInterest(asset);

        uint256 debtShares = userBorrowShares[asset][msg.sender];
        if (debtShares == 0) revert NoDebt();
        uint256 debtAmount = debtShares.mulWadUp(market.borrowIndex);
        uint256 toPull = amount > debtAmount ? debtAmount : amount;

        uint256 balanceBefore = IERC20(asset).balanceOf(address(this));
        IERC20(asset).safeTransferFrom(msg.sender, address(this), toPull);
        uint256 received = IERC20(asset).balanceOf(address(this)) - balanceBefore;

        uint256 sharesToBurn = received >= debtAmount ? debtShares : received.divWad(market.borrowIndex);
        userBorrowShares[asset][msg.sender] = debtShares - sharesToBurn;
        totalBorrowShares[asset] -= sharesToBurn;
        _syncTotalBorrowed(asset, market);

        emit Repay(asset, msg.sender, received);
    }

    /// @inheritdoc ILendingPool
    function liquidate(address assetCollateral, address assetBorrow, address user, uint256 debtToCover)
        external
        nonReentrant
        whenNotPaused
    {
        if (!markets[assetCollateral].isListed) revert MarketNotListed();
        if (!markets[assetBorrow].isListed) revert MarketNotListed();
        if (msg.sender == user) revert SelfLiquidationNotAllowed();
        if (debtToCover == 0) revert AmountZero();
        if (!userCollateralEnabled[assetCollateral][user]) revert CollateralNotEnabled();

        _accrueInterest(assetBorrow);
        _accrueInterest(assetCollateral);
        _accrueAllUserMarkets(user);

        uint256 healthFactor = _calculateHealth(user, false);
        if (healthFactor >= WAD) revert PositionHealthy();

        Market storage marketBorrow = markets[assetBorrow];
        uint256 userShares = userBorrowShares[assetBorrow][user];
        if (userShares == 0) revert NothingToLiquidate();
        uint256 userDebt = userShares.mulWadUp(marketBorrow.borrowIndex);
        uint256 maxClose = healthFactor < FULL_LIQUIDATION_HF ? userDebt : userDebt.mulWad(CLOSE_FACTOR);
        uint256 debtCovered = debtToCover > maxClose ? maxClose : debtToCover;

        uint256 seizeShares;
        uint256 seizeAssets;
        (debtCovered, seizeShares, seizeAssets) = _computeSeize(assetCollateral, assetBorrow, user, debtCovered);

        // Pull payment first and size everything from what actually arrived (fee-on-transfer safe).
        uint256 balanceBefore = IERC20(assetBorrow).balanceOf(address(this));
        IERC20(assetBorrow).safeTransferFrom(msg.sender, address(this), debtCovered);
        uint256 received = IERC20(assetBorrow).balanceOf(address(this)) - balanceBefore;
        if (received < debtCovered) {
            seizeShares = FixedPointMathLib.mulDiv(seizeShares, received, debtCovered);
            seizeAssets = FixedPointMathLib.mulDiv(seizeAssets, received, debtCovered);
            debtCovered = received;
        }

        uint256 sharesBurnt = debtCovered >= userDebt ? userShares : debtCovered.divWad(marketBorrow.borrowIndex);
        if (sharesBurnt == 0 || seizeShares == 0) revert AmountTooSmall();
        userBorrowShares[assetBorrow][user] = userShares - sharesBurnt;
        totalBorrowShares[assetBorrow] -= sharesBurnt;
        _syncTotalBorrowed(assetBorrow, marketBorrow);

        markets[assetCollateral].qTokenAddress.seize(user, msg.sender, seizeShares);

        emit Liquidate(assetCollateral, assetBorrow, user, debtCovered, seizeAssets, msg.sender);

        _writeOffBadDebt(user);
    }

    /**
     * @dev If `user` has no collateral left in any market, the remaining debt can never be repaid
     *      or liquidated. Write it off: cover it from reserves first, then spread the rest across
     *      suppliers by reducing totalSupplied, so every share takes the same loss instead of the
     *      last supplier to exit taking all of it, and no interest keeps accruing on it.
     */
    function _writeOffBadDebt(address user) internal {
        uint256 len = marketList.length;
        for (uint256 i = 0; i < len; i++) {
            address asset = marketList[i];
            if (userCollateralEnabled[asset][user] && markets[asset].qTokenAddress.balanceOf(user) > 0) return;
        }
        for (uint256 i = 0; i < len; i++) {
            address asset = marketList[i];
            uint256 shares = userBorrowShares[asset][user];
            if (shares == 0) continue;

            Market storage market = markets[asset];
            _accrueInterest(asset);
            uint256 debt = shares.mulWadUp(market.borrowIndex);
            userBorrowShares[asset][user] = 0;
            totalBorrowShares[asset] -= shares;
            _syncTotalBorrowed(asset, market);

            uint256 fromReserves = debt < totalReserves[asset] ? debt : totalReserves[asset];
            totalReserves[asset] -= fromReserves;
            uint256 loss = debt - fromReserves;
            market.totalSupplied = loss >= market.totalSupplied ? 0 : market.totalSupplied - loss;

            emit BadDebtWrittenOff(asset, user, debt, fromReserves);
        }
    }

    /**
     * @dev Collateral (in qToken shares) owed to the liquidator for `debtCovered`, including the bonus.
     *      If the borrower holds less collateral than that, seizes all of it and scales the
     *      covered debt down proportionally, so the liquidator never pays for collateral it does not get.
     */
    function _computeSeize(address assetCollateral, address assetBorrow, address user, uint256 debtCovered)
        internal
        view
        returns (uint256 debtCoveredFinal, uint256 seizeShares, uint256 seizeAssets)
    {
        Market storage marketCollateral = markets[assetCollateral];

        uint256 debtValueUsd = _toWad(debtCovered, _assetDecimals[assetBorrow]).mulWad(_getValidatedPrice(assetBorrow));
        uint256 seizeValueUsd = debtValueUsd.mulWad(WAD + marketCollateral.liqBonus);
        seizeAssets =
            _fromWad(seizeValueUsd.divWad(_getValidatedPrice(assetCollateral)), _assetDecimals[assetCollateral]);
        seizeShares = _toShares(marketCollateral, seizeAssets, false);

        uint256 available = marketCollateral.qTokenAddress.balanceOf(user);
        debtCoveredFinal = debtCovered;
        if (seizeShares > available) {
            debtCoveredFinal = FixedPointMathLib.mulDivUp(debtCovered, available, seizeShares);
            seizeShares = available;
            seizeAssets = _toAssets(marketCollateral, available, false);
        }
        if (seizeShares == 0 || debtCoveredFinal == 0) revert NothingToLiquidate();
    }

    // --- Internal Logic ---

    /// @dev Market totals as they would be after accruing interest up to this block.
    struct AccruedState {
        uint256 borrowIndex;
        uint256 totalBorrowed;
        uint256 totalSupplied;
        uint256 totalReserves;
    }

    /**
     * @dev Interest accrual as a pure projection. `_accrueInterest` stores its result and every view
     *      reads through it, so balances shown off-chain include interest up to the current block
     *      and always match what the next transaction will settle.
     */
    function _previewAccrual(address asset) internal view returns (AccruedState memory s) {
        Market storage market = markets[asset];
        s = AccruedState(market.borrowIndex, market.totalBorrowed, market.totalSupplied, totalReserves[asset]);

        // `<=` rather than `==`: a view evaluated at an earlier timestamp than the last update (some
        // RPC nodes after a local-chain snapshot revert) must return current state, not underflow.
        if (block.timestamp <= market.lastUpdateTimestamp || s.totalBorrowed == 0) return s;
        uint256 timeDelta = block.timestamp - market.lastUpdateTimestamp;

        InterestRateModel irm = market.interestRateModel;
        uint256 borrowRate = irm.getBorrowRate(irm.getUtilization(s.totalBorrowed, s.totalSupplied));
        uint256 accumulatedFactor = borrowRate * timeDelta / SECONDS_PER_YEAR; // WAD, simple interest over the period

        s.borrowIndex += s.borrowIndex.mulWad(accumulatedFactor);
        uint256 borrowedAfter = totalBorrowShares[asset].mulWadUp(s.borrowIndex);
        uint256 interestEarned = borrowedAfter > s.totalBorrowed ? borrowedAfter - s.totalBorrowed : 0;
        uint256 reserveShare = interestEarned.mulWad(irm.RESERVE_FACTOR());

        s.totalBorrowed = borrowedAfter;
        s.totalReserves += reserveShare;
        s.totalSupplied += interestEarned - reserveShare;
    }

    function _accrueInterest(address asset) internal {
        Market storage market = markets[asset];
        if (block.timestamp <= market.lastUpdateTimestamp) return;

        AccruedState memory s = _previewAccrual(asset);
        market.lastUpdateTimestamp = block.timestamp;
        market.borrowIndex = s.borrowIndex;
        market.totalBorrowed = s.totalBorrowed;
        market.totalSupplied = s.totalSupplied;
        totalReserves[asset] = s.totalReserves;
    }

    /// @dev Keeps the aggregate debt equal to the sum of scaled shares at the current index (rounded up).
    function _syncTotalBorrowed(address asset, Market storage market) internal {
        market.totalBorrowed = totalBorrowShares[asset].mulWadUp(market.borrowIndex);
    }

    /// @dev Accrues every market the user borrows from or uses as collateral, so health checks
    ///      see current debt and current collateral exchange rates.
    function _accrueAllUserMarkets(address user) internal {
        uint256 len = marketList.length;
        for (uint256 i = 0; i < len; i++) {
            address asset = marketList[i];
            if (userBorrowShares[asset][user] > 0 || userCollateralEnabled[asset][user]) _accrueInterest(asset);
        }
    }

    function _getValidatedPrice(address asset) internal view returns (uint256) {
        uint256 price = oracle.getAssetPrice(asset);
        if (price == 0) revert InvalidOraclePrice();
        return price;
    }

    /// @dev Shares for `assets`. One virtual share and one virtual asset keep the first deposit
    ///      from setting an arbitrary exchange rate.
    function _toShares(Market storage market, uint256 assets, bool roundUp) internal view returns (uint256) {
        uint256 totalShares = market.qTokenAddress.totalSupply() + 1;
        uint256 totalAssets = market.totalSupplied + 1;
        return roundUp
            ? FixedPointMathLib.mulDivUp(assets, totalShares, totalAssets)
            : FixedPointMathLib.mulDiv(assets, totalShares, totalAssets);
    }

    function _toAssets(Market storage market, uint256 shares, bool roundUp) internal view returns (uint256) {
        uint256 totalShares = market.qTokenAddress.totalSupply() + 1;
        uint256 totalAssets = market.totalSupplied + 1;
        return roundUp
            ? FixedPointMathLib.mulDivUp(shares, totalAssets, totalShares)
            : FixedPointMathLib.mulDiv(shares, totalAssets, totalShares);
    }

    /// @dev Same conversion as `_toAssets(.., false)` for given totals (used with projected totals).
    function _sharesToAssets(uint256 shares, uint256 totalSupplied, uint256 totalShares)
        internal
        pure
        returns (uint256)
    {
        return FixedPointMathLib.mulDiv(shares, totalSupplied + 1, totalShares + 1);
    }

    function _toWad(uint256 amount, uint8 decimals) internal pure returns (uint256) {
        if (decimals < 18) return amount * 10 ** (18 - decimals);
        if (decimals > 18) return amount / 10 ** (decimals - 18);
        return amount;
    }

    function _fromWad(uint256 amountWad, uint8 decimals) internal pure returns (uint256) {
        if (decimals < 18) return amountWad / 10 ** (18 - decimals);
        if (decimals > 18) return amountWad * 10 ** (decimals - 18);
        return amountWad;
    }

    // --- View Functions ---

    /// @inheritdoc ILendingPool
    function getMarketList() external view returns (address[] memory) {
        return marketList;
    }

    /// @inheritdoc ILendingPool
    function getUserHealthFactor(address user) public view returns (uint256) {
        return _calculateHealth(user, false);
    }

    /// @inheritdoc ILendingPool
    function balanceOfUnderlying(address asset, address user) external view returns (uint256) {
        Market storage market = markets[asset];
        if (!market.isListed) return 0;
        AccruedState memory s = _previewAccrual(asset);
        return
            _sharesToAssets(market.qTokenAddress.balanceOf(user), s.totalSupplied, market.qTokenAddress.totalSupply());
    }

    /// @inheritdoc ILendingPool
    function borrowBalance(address asset, address user) external view returns (uint256) {
        if (!markets[asset].isListed) return 0;
        return userBorrowShares[asset][user].mulWadUp(_previewAccrual(asset).borrowIndex);
    }

    /// @inheritdoc ILendingPool
    function accruedMarketState(address asset)
        external
        view
        returns (uint256 totalSupplied, uint256 totalBorrowed, uint256 borrowIndex, uint256 reserves)
    {
        AccruedState memory s = _previewAccrual(asset);
        return (s.totalSupplied, s.totalBorrowed, s.borrowIndex, s.totalReserves);
    }

    function _hasDebt(address user) internal view returns (bool) {
        uint256 len = marketList.length;
        for (uint256 i = 0; i < len; i++) {
            if (userBorrowShares[marketList[i]][user] > 0) return true;
        }
        return false;
    }

    /**
     * @dev Risk-adjusted collateral / debt in USD (WAD). `useLtv` selects the stricter LTV for
     *      actions that add risk (borrow, withdraw, disable collateral, qToken transfer);
     *      liquidation eligibility uses the liquidation threshold.
     */
    function _calculateHealth(address user, bool useLtv) internal view returns (uint256) {
        uint256 len = marketList.length;

        // A user without debt is always healthy; skip pricing so an oracle outage cannot lock them in.
        if (!_hasDebt(user)) return type(uint256).max;

        uint256 totalCollateralUsd = 0;
        uint256 totalDebtUsd = 0;
        for (uint256 i = 0; i < len; i++) {
            address asset = marketList[i];
            Market storage market = markets[asset];
            uint8 decimals = _assetDecimals[asset];

            uint256 shares = market.qTokenAddress.balanceOf(user);
            bool hasCollateral = shares > 0 && userCollateralEnabled[asset][user];
            uint256 borrowShares = userBorrowShares[asset][user];
            if (!hasCollateral && borrowShares == 0) continue;

            uint256 price = _getValidatedPrice(asset);
            // Identical to storage inside transactions (markets are accrued first); projects
            // interest to this block when called as a view.
            AccruedState memory s = _previewAccrual(asset);

            if (hasCollateral) {
                uint256 assets = _sharesToAssets(shares, s.totalSupplied, market.qTokenAddress.totalSupply());
                uint256 value = _toWad(assets, decimals).mulWad(price);
                totalCollateralUsd += value.mulWad(useLtv ? market.ltv : market.liqThreshold);
            }
            if (borrowShares > 0) {
                totalDebtUsd += _toWad(borrowShares.mulWadUp(s.borrowIndex), decimals).mulWadUp(price);
            }
        }

        if (totalDebtUsd == 0) return type(uint256).max;
        return totalCollateralUsd.divWad(totalDebtUsd);
    }

    // --- Oracle Governance ---

    /// @inheritdoc ILendingPool
    function proposeOracle(address newOracle) external onlyOwner {
        if (newOracle == address(0)) revert ZeroAddress();
        pendingOracle = newOracle;
        oracleUpdateInitiated = block.timestamp;
        emit OracleUpdateProposed(newOracle, block.timestamp + ORACLE_TIMELOCK);
    }

    /// @inheritdoc ILendingPool
    function confirmOracle() external onlyOwner {
        if (pendingOracle == address(0)) revert ZeroAddress();
        if (block.timestamp < oracleUpdateInitiated + ORACLE_TIMELOCK) revert OracleTimelockNotMet();

        // The new oracle must price every listed market, or liquidations would stop.
        uint256 len = marketList.length;
        for (uint256 i = 0; i < len; i++) {
            if (IPriceOracle(pendingOracle).getAssetPrice(marketList[i]) == 0) revert InvalidOraclePrice();
        }

        address oldOracle = address(oracle);
        oracle = IPriceOracle(pendingOracle);
        pendingOracle = address(0);
        oracleUpdateInitiated = 0;
        emit OracleUpdated(oldOracle, address(oracle));
    }

    /// @inheritdoc ILendingPool
    function checkHealthAfterTransfer(address user) external {
        if (!isRegisteredQToken[msg.sender]) revert CallerNotQToken();
        // Pool-driven share movements never call back; a callback while locked is a token-hook reentry.
        if (_reentrancyGuardEntered()) revert ReentrancyGuardReentrantCall();

        address asset = qToken(msg.sender).UNDERLYING_ASSET();
        if (!userCollateralEnabled[asset][user]) return;

        _accrueAllUserMarkets(user);
        if (_calculateHealth(user, true) < WAD) revert HealthFactorTooLow();
    }

    /// @dev Disabled: a pool without an owner could never be unpaused or have its oracle rotated.
    function renounceOwnership() public view override onlyOwner {
        revert RenounceDisabled();
    }

    /// @inheritdoc ILendingPool
    function pause() external onlyOwner {
        _pause();
    }

    /// @inheritdoc ILendingPool
    function unpause() external onlyOwner {
        _unpause();
    }
}

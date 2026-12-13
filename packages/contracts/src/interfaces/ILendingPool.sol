// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { InterestRateModel } from "../core/InterestRateModel.sol";
import { qToken } from "../tokens/qToken.sol";

interface ILendingPool {
    // Data Structures
    struct Market {
        bool isListed;
        uint256 ltv; // Loan to Value (e.g. 0.8e18)
        uint256 liqThreshold; // Liquidation Threshold (e.g. 0.85e18)
        uint256 liqBonus; // Bonus for liquidators (e.g. 0.05e18)
        InterestRateModel interestRateModel;
        qToken qTokenAddress; // Share token; underlying claim = shares * totalSupplied / totalShares
        uint256 totalSupplied; // Underlying owed to suppliers (principal + supplier interest)
        uint256 totalBorrowed; // Underlying owed by borrowers (principal + interest)
        uint256 borrowIndex; // Accumulator for borrow interest (starts at 1e18)
        uint256 lastUpdateTimestamp;
    }

    // Events
    event MarketInitialized(address indexed asset, address qToken);
    event Supply(address indexed asset, address indexed user, uint256 amount);
    event Withdraw(address indexed asset, address indexed user, uint256 amount);
    event Borrow(address indexed asset, address indexed user, uint256 amount);
    event Repay(address indexed asset, address indexed user, uint256 amount);
    /// @param collateralSeized Underlying amount of collateral transferred (as qToken shares) to the liquidator.
    event Liquidate(
        address indexed collateralAsset,
        address indexed debtAsset,
        address indexed user,
        uint256 debtCovered,
        uint256 collateralSeized,
        address liquidator
    );
    event ReserveUsedAsCollateralEnabled(address indexed asset, address indexed user);
    event ReserveUsedAsCollateralDisabled(address indexed asset, address indexed user);
    /// @param coveredByReserves Part of `debt` absorbed by reserves; the rest reduced totalSupplied.
    event BadDebtWrittenOff(address indexed asset, address indexed user, uint256 debt, uint256 coveredByReserves);
    event ReservesWithdrawn(address indexed asset, address indexed to, uint256 amount);
    event OracleUpdated(address indexed oldOracle, address indexed newOracle);
    event OracleUpdateProposed(address indexed newOracle, uint256 executableAt);

    // Errors
    error MarketNotListed();
    error MarketAlreadyListed();
    error InsufficientCollateral();
    error HealthFactorTooLow();
    error PositionHealthy();
    error CollateralNotEnabled();
    error AmountZero();
    error AmountTooSmall();
    error InsufficientReserves();
    error TransferFailed();
    error ZeroAddress();
    error InvalidLTV();
    error InvalidThreshold();
    error InvalidBonus();
    error InvalidOraclePrice();
    error NothingToLiquidate();
    error LiquidationTooLarge();
    error MaxMarketsReached();
    error OracleTimelockNotMet();
    error CallerNotQToken();
    error SelfLiquidationNotAllowed();

    /**
     * @notice Initializes a new market. Requires ltv <= liqThreshold and
     *         liqThreshold * (1 + liqBonus) < 1 so liquidations always improve a position.
     */
    function initMarket(
        address asset,
        address _irModel,
        uint256 _ltv,
        uint256 _liqThreshold,
        uint256 _liqBonus,
        string memory _name,
        string memory _symbol
    ) external;

    /// @notice Sets whether the caller uses `asset` as collateral. Disabling requires staying within LTV.
    function setUserUseReserveAsCollateral(address asset, bool useAsCollateral) external;

    /// @notice Supply `amount` of `asset` and receive qToken shares.
    function supply(address asset, uint256 amount) external;

    /// @notice Withdraw `amount` of underlying. Pass type(uint256).max to withdraw the full balance.
    function withdraw(address asset, uint256 amount) external;

    /// @notice Borrow `amount` of `asset`. The account must stay within its LTV.
    function borrow(address asset, uint256 amount) external;

    /// @notice Repay up to `amount` of the caller's debt. Pass type(uint256).max to repay in full.
    function repay(address asset, uint256 amount) external;

    /**
     * @notice Liquidate a position whose health factor is below 1.
     * @dev Repays up to CLOSE_FACTOR of the debt (all of it when HF < FULL_LIQUIDATION_HF) and seizes
     *      collateral plus bonus as qToken shares. The collateral asset must be enabled by the borrower.
     *      Fee-on-transfer payments are sized by what arrives. If the borrower has no collateral left
     *      afterwards, the remaining debt is written off against reserves, then suppliers.
     */
    function liquidate(address assetCollateral, address assetBorrow, address user, uint256 debtToCover) external;

    /// @notice Sends accrued protocol reserves to `to`. Owner only.
    function withdrawReserves(address asset, uint256 amount, address to) external;

    function getMarketList() external view returns (address[] memory);

    /// @notice Health factor (WAD) using liquidation thresholds; < 1e18 is liquidatable.
    function getUserHealthFactor(address user) external view returns (uint256);

    /// @notice Underlying value of `user`'s qToken shares in `asset`'s market (as of the last accrual).
    function balanceOfUnderlying(address asset, address user) external view returns (uint256);

    /// @notice Debt of `user` in `asset` (as of the last accrual), rounded up.
    function borrowBalance(address asset, address user) external view returns (uint256);

    function markets(address asset)
        external
        view
        returns (
            bool isListed,
            uint256 ltv,
            uint256 liqThreshold,
            uint256 liqBonus,
            InterestRateModel interestRateModel,
            qToken qTokenAddress,
            uint256 totalSupplied,
            uint256 totalBorrowed,
            uint256 borrowIndex,
            uint256 lastUpdateTimestamp
        );

    function userBorrowShares(address asset, address user) external view returns (uint256);

    function userCollateralEnabled(address asset, address user) external view returns (bool);

    function totalBorrowShares(address asset) external view returns (uint256);

    function totalReserves(address asset) external view returns (uint256);

    /// @notice Proposes a new price oracle. Must wait ORACLE_TIMELOCK before confirming.
    function proposeOracle(address newOracle) external;

    /// @notice Confirms a previously proposed oracle after the timelock has elapsed.
    function confirmOracle() external;

    /// @notice Callback from qToken to verify the sender stays within LTV after a direct transfer.
    function checkHealthAfterTransfer(address user) external;

    function pause() external;

    function unpause() external;
}

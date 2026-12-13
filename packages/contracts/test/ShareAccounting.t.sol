// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { ERC20 } from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { ReentrancyGuard } from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

import { LendingPool } from "../src/core/LendingPool.sol";
import { InterestRateModel } from "../src/core/InterestRateModel.sol";
import { MockPriceOracle } from "../src/mocks/MockPriceOracle.sol";
import { MockERC20 } from "../src/mocks/MockERC20.sol";
import { qToken } from "../src/tokens/qToken.sol";
import { ILendingPool } from "../src/interfaces/ILendingPool.sol";
import { UiPoolDataProvider } from "../src/periphery/UiPoolDataProvider.sol";

/// @dev Token whose transferFrom calls back into an attacker hook (ERC777-style).
contract HookToken is ERC20 {
    address public hook;

    constructor() ERC20("HOOK", "HOOK") { }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function setHook(address h) external {
        hook = h;
    }

    function transferFrom(address from, address to, uint256 value) public override returns (bool) {
        if (hook != address(0)) HookAttacker(hook).onHook();
        return super.transferFrom(from, to, value);
    }
}

contract HookAttacker {
    qToken public q;
    address public receiver;

    function arm(qToken q_, address receiver_) external {
        q = q_;
        receiver = receiver_;
    }

    function onHook() external {
        if (address(q) != address(0)) q.transfer(receiver, 1);
    }
}

contract ShareAccountingTest is Test {
    LendingPool pool;
    InterestRateModel irModel;
    MockPriceOracle oracle;
    MockERC20 usdc; // 6 decimals
    MockERC20 weth; // 18 decimals

    address alice = makeAddr("alice"); // supplier
    address bob = makeAddr("bob"); // borrower
    address carol = makeAddr("carol"); // liquidator
    address treasury = makeAddr("treasury");

    function setUp() public {
        irModel = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
        oracle = new MockPriceOracle();
        pool = new LendingPool(address(oracle));

        usdc = new MockERC20("USD Coin", "USDC", 6, 0);
        weth = new MockERC20("Wrapped Ether", "WETH", 18, 0);
        oracle.setPrice(address(usdc), 1e18);
        oracle.setPrice(address(weth), 2000e18);

        pool.initMarket(address(usdc), address(irModel), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");
        pool.initMarket(address(weth), address(irModel), 0.75e18, 0.8e18, 0.05e18, "qWETH", "qWETH");

        address[3] memory users = [alice, bob, carol];
        for (uint256 i = 0; i < users.length; i++) {
            usdc.mint(users[i], 1_000_000e6);
            weth.mint(users[i], 1000e18);
            vm.startPrank(users[i]);
            usdc.approve(address(pool), type(uint256).max);
            weth.approve(address(pool), type(uint256).max);
            vm.stopPrank();
        }
    }

    function _q(address asset) internal view returns (qToken q) {
        (,,,,, q,,,,) = pool.markets(asset);
    }

    // ==================== Supplier yield ====================

    function test_SupplierEarnsInterest() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);

        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.stopPrank();

        vm.warp(block.timestamp + 365 days);

        // Bob repays everything, which accrues a year of interest.
        vm.prank(bob);
        pool.repay(address(usdc), type(uint256).max);
        assertEq(pool.userBorrowShares(address(usdc), bob), 0);

        uint256 aliceBalance = pool.balanceOfUnderlying(address(usdc), alice);
        assertGt(aliceBalance, 100_000e6, "supplier must earn interest");

        uint256 before = usdc.balanceOf(alice);
        vm.prank(alice);
        pool.withdraw(address(usdc), type(uint256).max);
        assertEq(usdc.balanceOf(alice) - before, aliceBalance);
        assertEq(_q(address(usdc)).balanceOf(alice), 0);

        // Reserves (10% of interest) remain and the pool is still solvent for them.
        uint256 reserves = pool.totalReserves(address(usdc));
        assertGt(reserves, 0);
        assertGe(usdc.balanceOf(address(pool)), reserves);
    }

    function test_SecondSupplierDoesNotStealAccruedInterest() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.stopPrank();

        vm.warp(block.timestamp + 180 days);

        vm.prank(carol);
        pool.supply(address(usdc), 100_000e6);

        // Carol's claim is what she put in (minus at most 1 wei rounding), not a share of past interest.
        uint256 carolBalance = pool.balanceOfUnderlying(address(usdc), carol);
        assertApproxEqAbs(carolBalance, 100_000e6, 1);
        assertGt(pool.balanceOfUnderlying(address(usdc), alice), 100_000e6);
    }

    function test_WithdrawReserves_OnlyOwnerAndBounded() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.stopPrank();
        vm.warp(block.timestamp + 365 days);
        vm.prank(bob);
        pool.repay(address(usdc), type(uint256).max);

        uint256 reserves = pool.totalReserves(address(usdc));

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        pool.withdrawReserves(address(usdc), reserves, alice);

        vm.expectRevert(ILendingPool.InsufficientReserves.selector);
        pool.withdrawReserves(address(usdc), reserves + 1, treasury);

        pool.withdrawReserves(address(usdc), reserves, treasury);
        assertEq(usdc.balanceOf(treasury), reserves);
        assertEq(pool.totalReserves(address(usdc)), 0);

        // Suppliers can still exit in full after reserves are taken.
        vm.prank(alice);
        pool.withdraw(address(usdc), type(uint256).max);
    }

    function test_Supply_RevertDustThatMintsZeroShares() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 90_000e6);
        vm.stopPrank();
        vm.warp(block.timestamp + 3650 days); // exchange rate well above 1
        vm.prank(bob);
        pool.repay(address(usdc), type(uint256).max);

        vm.prank(carol);
        vm.expectRevert(ILendingPool.AmountTooSmall.selector);
        pool.supply(address(usdc), 1);
    }

    // ==================== Rounding ====================

    function test_Borrow_DustAlwaysCreatesDebt() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.warp(block.timestamp + 365 days);
        pool.borrow(address(usdc), 1); // index > 1 now
        vm.stopPrank();

        vm.startPrank(carol);
        pool.supply(address(weth), 1e18);
        pool.borrow(address(usdc), 1);
        vm.stopPrank();
        assertGt(pool.userBorrowShares(address(usdc), carol), 0, "1 wei borrow must not be free");
        assertGe(pool.borrowBalance(address(usdc), carol), 1);
    }

    function test_WithdrawExact_BurnsRoundedUpShares() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.stopPrank();
        vm.warp(block.timestamp + 365 days);
        vm.prank(bob);
        pool.repay(address(usdc), type(uint256).max);

        uint256 sharesBefore = _q(address(usdc)).balanceOf(alice);
        vm.prank(alice);
        pool.withdraw(address(usdc), 1);
        assertGe(sharesBefore - _q(address(usdc)).balanceOf(alice), 1);
    }

    // ==================== Collateral safety ====================

    function test_Liquidate_RevertIfCollateralNotEnabled() public {
        vm.prank(alice);
        pool.supply(address(weth), 100e18);

        vm.startPrank(bob);
        pool.supply(address(usdc), 10_000e6); // collateral
        pool.supply(address(weth), 10e18); // savings, not collateral
        pool.setUserUseReserveAsCollateral(address(weth), false);
        pool.borrow(address(weth), 3.5e18); // 7,000 USD vs 8,000 USD borrow power
        vm.stopPrank();

        oracle.setPrice(address(usdc), 0.8e18); // HF < 1

        vm.prank(carol);
        vm.expectRevert(ILendingPool.CollateralNotEnabled.selector);
        pool.liquidate(address(weth), address(weth), bob, 1e18);

        // The legitimate collateral can still be liquidated.
        vm.prank(carol);
        pool.liquidate(address(usdc), address(weth), bob, 1e18);
    }

    function test_Withdraw_NonCollateralAllowedWhileUnderwater() public {
        vm.prank(alice);
        pool.supply(address(weth), 100e18);

        vm.startPrank(bob);
        pool.supply(address(usdc), 10_000e6);
        pool.supply(address(weth), 10e18);
        pool.setUserUseReserveAsCollateral(address(weth), false);
        pool.borrow(address(weth), 3.5e18);
        vm.stopPrank();

        oracle.setPrice(address(usdc), 0.8e18);

        vm.prank(bob);
        pool.withdraw(address(weth), 10e18); // not collateral: must not be trapped

        vm.prank(bob);
        vm.expectRevert(ILendingPool.HealthFactorTooLow.selector);
        pool.withdraw(address(usdc), 1e6);
    }

    function test_Withdraw_UsesLtvNotLiquidationThreshold() public {
        vm.prank(alice);
        pool.supply(address(weth), 100e18);

        vm.startPrank(bob);
        pool.supply(address(usdc), 10_000e6);
        pool.borrow(address(weth), 3.9e18); // 7,800 of 8,000 borrow power
        // Withdrawing 300 USDC keeps HF(liq) > 1 but breaks LTV: must revert.
        vm.expectRevert(ILendingPool.HealthFactorTooLow.selector);
        pool.withdraw(address(usdc), 300e6);
        vm.stopPrank();
    }

    function test_InitMarket_RevertIfBonusMakesLiquidationUnprofitableForProtocol() public {
        MockERC20 t = new MockERC20("T", "T", 18, 0);
        oracle.setPrice(address(t), 1e18);
        vm.expectRevert(ILendingPool.InvalidBonus.selector);
        pool.initMarket(address(t), address(irModel), 0.9e18, 0.95e18, 0.06e18, "qT", "qT"); // 0.95 * 1.06 > 1
    }

    function test_DeepUnderwaterLiquidation_ScalesDebtToSeizedCollateral() public {
        vm.prank(alice);
        pool.supply(address(weth), 100e18);

        vm.startPrank(bob);
        pool.supply(address(usdc), 10_000e6);
        pool.borrow(address(weth), 3.9e18); // 7,800 USD
        vm.stopPrank();

        oracle.setPrice(address(usdc), 0.3e18); // collateral now worth 3,000 USD

        uint256 carolWethBefore = weth.balanceOf(carol);
        vm.prank(carol);
        pool.liquidate(address(usdc), address(weth), bob, type(uint256).max);

        uint256 paid = carolWethBefore - weth.balanceOf(carol);
        // All collateral seized: 3,000 USD; liquidator pays 3,000 / 1.05 USD of debt, not the full close amount.
        assertEq(_q(address(usdc)).balanceOf(bob), 0);
        assertApproxEqRel(paid * 2000, uint256(3000e18) * 1e18 / 1.05e18, 1e14);
        assertLt(paid, 1.95e18);
    }

    // ==================== Reentrancy ====================

    function test_QTokenTransferDuringPoolCallIsBlocked() public {
        HookToken hookToken = new HookToken();
        oracle.setPrice(address(hookToken), 1e18);
        pool.initMarket(address(hookToken), address(irModel), 0.5e18, 0.6e18, 0.05e18, "qH", "qH");

        HookAttacker attacker = new HookAttacker();
        // Attacker owns some qUSDC so the hook has something to move.
        usdc.mint(address(attacker), 1000e6);
        vm.startPrank(address(attacker));
        usdc.approve(address(pool), type(uint256).max);
        pool.supply(address(usdc), 1000e6);
        hookToken.approve(address(pool), type(uint256).max);
        vm.stopPrank();
        hookToken.mint(address(attacker), 100e18);

        attacker.arm(_q(address(usdc)), alice);
        hookToken.setHook(address(attacker));

        vm.prank(address(attacker));
        vm.expectRevert(ReentrancyGuard.ReentrancyGuardReentrantCall.selector);
        pool.supply(address(hookToken), 1e18);
    }

    // ==================== Ownership ====================

    function test_OwnershipIsTwoStep() public {
        pool.transferOwnership(alice);
        assertEq(pool.owner(), address(this));
        vm.prank(alice);
        pool.acceptOwnership();
        assertEq(pool.owner(), alice);
    }

    // ==================== Fuzz ====================

    function testFuzz_SupplyWithdrawNeverProfitsWithoutInterest(uint96 a, uint96 b) public {
        uint256 amountA = bound(uint256(a), 1, 500_000e6);
        uint256 amountB = bound(uint256(b), 1, 500_000e6);

        vm.prank(alice);
        pool.supply(address(usdc), amountA);
        uint256 before = usdc.balanceOf(carol);
        vm.startPrank(carol);
        pool.supply(address(usdc), amountB);
        pool.withdraw(address(usdc), type(uint256).max);
        vm.stopPrank();
        assertLe(usdc.balanceOf(carol), before, "round trip must not create value");
    }

    // ==================== Accrued views ====================

    /// Views must include interest up to now even if nobody has touched the market since.
    function test_ViewsProjectInterestWithoutInteraction() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.stopPrank();

        uint256 debtBefore = pool.borrowBalance(address(usdc), bob);
        uint256 supplyBefore = pool.balanceOfUnderlying(address(usdc), alice);
        uint256 hfBefore = pool.getUserHealthFactor(bob);

        vm.warp(block.timestamp + 180 days); // no transactions in between

        uint256 debtView = pool.borrowBalance(address(usdc), bob);
        uint256 supplyView = pool.balanceOfUnderlying(address(usdc), alice);
        assertGt(debtView, debtBefore);
        assertGt(supplyView, supplyBefore);
        assertLt(pool.getUserHealthFactor(bob), hfBefore);

        // The projection matches what a transaction then settles.
        vm.prank(alice);
        pool.supply(address(usdc), 1e6); // accrues the market
        assertEq(pool.borrowBalance(address(usdc), bob), debtView);
        (uint256 totalSupplied,,,) = pool.accruedMarketState(address(usdc));
        (,,,,,, uint256 storedSupplied,,,) = pool.markets(address(usdc));
        assertEq(totalSupplied, storedSupplied);
    }

    /// Views must not revert when evaluated at a timestamp before the market's last update.
    function test_ViewsDoNotRevertWhenClockIsBehindLastUpdate() public {
        vm.prank(alice);
        pool.supply(address(usdc), 100_000e6);
        vm.startPrank(bob);
        pool.supply(address(weth), 100e18);
        pool.borrow(address(usdc), 50_000e6);
        vm.stopPrank();

        vm.warp(block.timestamp + 30 days);
        vm.prank(alice);
        pool.supply(address(usdc), 1e6); // lastUpdateTimestamp = now
        uint256 debt = pool.borrowBalance(address(usdc), bob);

        vm.warp(block.timestamp - 1 days); // clock behind the last update
        assertEq(pool.borrowBalance(address(usdc), bob), debt);
        pool.balanceOfUnderlying(address(usdc), alice);
        pool.getUserHealthFactor(bob);
        new UiPoolDataProvider().getMarketData(pool);
    }
}

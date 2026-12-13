// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";

import { LendingPool } from "../../src/core/LendingPool.sol";
import { InterestRateModel } from "../../src/core/InterestRateModel.sol";
import { MockPriceOracle } from "../../src/mocks/MockPriceOracle.sol";
import { MockERC20 } from "../../src/mocks/MockERC20.sol";
import { ILendingPool } from "../../src/interfaces/ILendingPool.sol";
import { qToken } from "../../src/tokens/qToken.sol";

/// @notice H-01 PoC: bad debt is never realized. It stays in totalBorrowed, keeps accruing interest that is
///         credited to suppliers (totalSupplied) and to withdrawable reserves, and the whole loss lands on
///         whichever suppliers exit last. Fixed by LendingPool._writeOffBadDebt; these tests assert the safe behavior.
contract AuditBadDebtTest is Test {
    LendingPool pool;
    MockPriceOracle oracle;
    MockERC20 usdc; // 6 decimals
    MockERC20 weth; // 18 decimals

    address alice = makeAddr("alice"); // supplier 1
    address carol = makeAddr("carol"); // supplier 2
    address bob = makeAddr("bob"); // borrower that goes underwater
    address dave = makeAddr("dave"); // liquidator
    address treasury = makeAddr("treasury");

    function setUp() public {
        InterestRateModel irm = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
        oracle = new MockPriceOracle();
        pool = new LendingPool(address(oracle));
        usdc = new MockERC20("USD Coin", "USDC", 6, 0);
        weth = new MockERC20("Wrapped Ether", "WETH", 18, 0);
        oracle.setPrice(address(usdc), 1e18);
        oracle.setPrice(address(weth), 2000e18);
        pool.initMarket(address(usdc), address(irm), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");
        pool.initMarket(address(weth), address(irm), 0.75e18, 0.8e18, 0.05e18, "qWETH", "qWETH");

        address[4] memory users = [alice, carol, bob, dave];
        for (uint256 i = 0; i < users.length; i++) {
            usdc.mint(users[i], 100_000e6);
            weth.mint(users[i], 10e18);
            vm.startPrank(users[i]);
            usdc.approve(address(pool), type(uint256).max);
            weth.approve(address(pool), type(uint256).max);
            vm.stopPrank();
        }

        vm.prank(alice);
        pool.supply(address(usdc), 10_000e6);
        vm.prank(carol);
        pool.supply(address(usdc), 10_000e6);

        // Bob: 1 WETH ($2000) collateral, borrows 1500 USDC (exactly at LTV).
        vm.startPrank(bob);
        pool.supply(address(weth), 1e18);
        pool.borrow(address(usdc), 1500e6);
        vm.stopPrank();

        // 50% price gap: collateral $1000 < debt $1500.
        oracle.setPrice(address(weth), 1000e18);

        // HF ~0.53 < 0.95 allows a full close; the capping branch seizes all collateral and the
        // residual debt is written off in the same call.
        vm.startPrank(dave);
        pool.liquidate(address(weth), address(usdc), bob, type(uint256).max);
        vm.expectRevert(ILendingPool.PositionHealthy.selector); // nothing owed any more
        pool.liquidate(address(weth), address(usdc), bob, type(uint256).max);
        vm.stopPrank();
    }

    function _qUsdc() internal view returns (qToken q) {
        (,,,,, q,,,,) = pool.markets(address(usdc));
    }

    /// Bob has zero collateral left but ~547 USDC of "debt" stays on the books forever; nobody can clear it
    /// (repay has no onBehalfOf, liquidation needs collateral).
    function test_H01_BadDebtIsNeverWrittenOff() public view {
        (,,,,, qToken qWeth,,,,) = pool.markets(address(weth));
        assertEq(qWeth.balanceOf(bob), 0, "bob has no collateral left");
        assertEq(pool.borrowBalance(address(usdc), bob), 0, "uncollateralized debt should be written off");
    }

    /// With no performing loans, suppliers' claims and reserves must not exceed the cash that exists.
    /// After one year the books claim cash + phantom interest on the bad debt.
    function test_H01_PhantomInterestOnBadDebtInflatesClaims() public {
        vm.warp(block.timestamp + 365 days);
        vm.prank(alice);
        pool.supply(address(usdc), 1e6); // any interaction accrues

        (,,,,,, uint256 totalSupplied,,,) = pool.markets(address(usdc));
        uint256 cash = usdc.balanceOf(address(pool));
        emit log_named_decimal_uint("cash", cash, 6);
        emit log_named_decimal_uint("totalSupplied", totalSupplied, 6);
        emit log_named_decimal_uint("totalReserves", pool.totalReserves(address(usdc)), 6);
        emit log_named_decimal_uint("bad debt", pool.borrowBalance(address(usdc), bob), 6);
        assertLe(totalSupplied + pool.totalReserves(address(usdc)), cash, "claims exceed the only real asset (cash)");
    }

    /// Written-off debt stops accruing interest, so no phantom reserves can be paid out.
    function test_H01_NoReservesAccrueOnWrittenOffDebt() public {
        uint256 reservesBefore = pool.totalReserves(address(usdc));
        vm.warp(block.timestamp + 365 days);
        vm.prank(alice);
        pool.supply(address(usdc), 1e6); // accrues
        assertEq(pool.totalReserves(address(usdc)), reservesBefore, "no interest accrues on written-off debt");
    }

    /// Identical suppliers share the written-off loss pro rata; nobody is left unable to exit.
    function test_H01_LossSocialized_IdenticalSuppliersExitEqually() public {
        vm.warp(block.timestamp + 30 days);

        uint256 a0 = usdc.balanceOf(alice);
        vm.prank(alice);
        pool.withdraw(address(usdc), type(uint256).max);
        uint256 aliceOut = usdc.balanceOf(alice) - a0;

        uint256 c0 = usdc.balanceOf(carol);
        vm.prank(carol);
        pool.withdraw(address(usdc), type(uint256).max); // must not revert
        uint256 carolOut = usdc.balanceOf(carol) - c0;

        emit log_named_decimal_uint("alice out", aliceOut, 6);
        emit log_named_decimal_uint("carol out", carolOut, 6);
        assertApproxEqAbs(aliceOut, carolOut, 1, "loss must be shared pro rata between identical suppliers");
        assertLt(aliceOut, 10_000e6, "suppliers absorb the bad debt");
    }
}

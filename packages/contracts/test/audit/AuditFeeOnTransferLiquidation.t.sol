// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";

import { LendingPool } from "../../src/core/LendingPool.sol";
import { InterestRateModel } from "../../src/core/InterestRateModel.sol";
import { MockPriceOracle } from "../../src/mocks/MockPriceOracle.sol";
import { MockERC20 } from "../../src/mocks/MockERC20.sol";
import { MockFeeERC20 } from "../../src/mocks/MockFeeERC20.sol";

/// @notice M-02 PoC: supply/repay are written to be fee-on-transfer safe, but liquidate() requires the pool to
///         receive exactly `debtCovered`. Any non-zero transfer fee makes every liquidation of a FOT debt
///         revert, so FOT borrows can never be liquidated. Test asserts liquidation works (fixed).
contract AuditFeeOnTransferLiquidationTest is Test {
    LendingPool pool;
    MockPriceOracle oracle;
    MockERC20 usdc;
    MockFeeERC20 fot;

    address lender = makeAddr("lender");
    address bob = makeAddr("bob");
    address liquidator = makeAddr("liquidator");

    function setUp() public {
        InterestRateModel irm = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
        oracle = new MockPriceOracle();
        pool = new LendingPool(address(oracle));
        usdc = new MockERC20("USD Coin", "USDC", 18, 0);
        fot = new MockFeeERC20("Fee Token", "FOT", 18);
        oracle.setPrice(address(usdc), 1e18);
        oracle.setPrice(address(fot), 1e18);
        pool.initMarket(address(usdc), address(irm), 0.8e18, 0.85e18, 0.05e18, "qUSDC", "qUSDC");
        pool.initMarket(address(fot), address(irm), 0.8e18, 0.85e18, 0.05e18, "qFOT", "qFOT");

        fot.mint(lender, 100_000e18);
        vm.startPrank(lender);
        fot.approve(address(pool), type(uint256).max);
        pool.supply(address(fot), 100_000e18);
        vm.stopPrank();

        usdc.mint(bob, 1000e18);
        vm.startPrank(bob);
        usdc.approve(address(pool), type(uint256).max);
        pool.supply(address(usdc), 1000e18);
        pool.borrow(address(fot), 700e18);
        vm.stopPrank();

        fot.mint(liquidator, 10_000e18);
        vm.prank(liquidator);
        fot.approve(address(pool), type(uint256).max);
    }

    function test_M02_FeeOnTransferDebtCannotBeLiquidated() public {
        oracle.setPrice(address(fot), 1.5e18); // debt $1050 vs threshold-weighted collateral $850
        assertLt(pool.getUserHealthFactor(bob), 1e18);

        vm.prank(liquidator);
        pool.liquidate(address(usdc), address(fot), bob, 100e18); // reverts TransferFailed
        assertLt(pool.borrowBalance(address(fot), bob), 1050e18 / 1.5e18 * 1e18);
    }
}

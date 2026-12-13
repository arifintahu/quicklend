// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { Test } from "forge-std/Test.sol";
import { InterestRateModel } from "../src/core/InterestRateModel.sol";

contract InterestRateModelTest is Test {
    InterestRateModel model;

    function setUp() public {
        model = new InterestRateModel(0.02e18, 0.1e18, 0, 1e18, 0.1e18);
    }

    function test_GetUtilization() public view {
        assertEq(model.getUtilization(0, 100), 0);
        assertEq(model.getUtilization(50e18, 100e18), 0.5e18);
        assertEq(model.getUtilization(100e18, 100e18), 1e18);
    }

    function test_GetUtilization_ZeroSupply() public view {
        // When totalSupplied is 0, utilization should be 0
        assertEq(model.getUtilization(100e18, 0), 0);
    }

    function test_BorrowRate() public view {
        // Base = 0.02e18, Slope = 0.10e18
        // At 0% util: 0.02e18
        assertEq(model.getBorrowRate(0), 0.02e18);

        // At 50% util: 0.02 + (0.5 * 0.10) = 0.02 + 0.05 = 0.07
        assertEq(model.getBorrowRate(0.5e18), 0.07e18);

        // At 100% util: 0.02 + 0.10 = 0.12
        assertEq(model.getBorrowRate(1e18), 0.12e18);
    }

    function test_SupplyRate() public view {
        // SupplyRate = BorrowRate * Utilization * (1 - ReserveFactor)
        // ReserveFactor = 10%

        // At 50% util, borrowRate = 0.07e18
        // SupplyRate = 0.07 * 0.5 * 0.9 = 0.0315
        uint256 borrowRate = model.getBorrowRate(0.5e18);
        uint256 supplyRate = model.getSupplyRate(borrowRate, 0.5e18);
        assertEq(supplyRate, 0.0315e18);

        // At 100% util, borrowRate = 0.12e18
        // SupplyRate = 0.12 * 1.0 * 0.9 = 0.108
        borrowRate = model.getBorrowRate(1e18);
        supplyRate = model.getSupplyRate(borrowRate, 1e18);
        assertEq(supplyRate, 0.108e18);
    }

    function test_GetRates() public view {
        // getRates should return both borrow and supply rates
        (uint256 borrowRate, uint256 supplyRate) = model.getRates(50e18, 100e18);

        // At 50% utilization
        assertEq(borrowRate, 0.07e18);
        // SupplyRate = 0.07 * 0.5 * 0.9 = 0.0315
        assertEq(supplyRate, 0.0315e18);
    }

    function test_GetRates_ZeroUtilization() public view {
        (uint256 borrowRate, uint256 supplyRate) = model.getRates(0, 100e18);

        // At 0% utilization, borrowRate = baseRate
        assertEq(borrowRate, 0.02e18);
        // SupplyRate = 0.02 * 0 * 0.9 = 0
        assertEq(supplyRate, 0);
    }
}

contract KinkedInterestRateModelTest is Test {
    // USDC-style curve: 0% base, +4% up to 90% utilization, then +60% more by 100%.
    InterestRateModel model = new InterestRateModel(0, 0.04e18, 0.6e18, 0.9e18, 0.1e18);

    function test_RateAtKeyPoints() public view {
        assertEq(model.getBorrowRate(0), 0);
        assertEq(model.getBorrowRate(0.45e18), 0.02e18); // halfway to the kink
        assertEq(model.getBorrowRate(0.9e18), 0.04e18); // at the kink
        assertEq(model.getBorrowRate(0.95e18), 0.34e18); // halfway up the steep part
        assertEq(model.getBorrowRate(1e18), 0.64e18); // fully utilized
    }

    function test_UtilizationAndRateCappedAtFull() public view {
        assertEq(model.getUtilization(150e18, 100e18), 1e18);
        assertEq(model.getBorrowRate(2e18), model.getBorrowRate(1e18));
    }

    function test_SupplyRateKeepsReserveShare() public view {
        (uint256 borrowRate, uint256 supplyRate) = model.getRates(90e18, 100e18);
        assertEq(borrowRate, 0.04e18);
        assertEq(supplyRate, 0.0324e18); // 4% * 90% * (1 - 10%)
    }

    function testFuzz_RateIsMonotonic(uint256 a, uint256 b) public view {
        a = bound(a, 0, 1e18);
        b = bound(b, a, 1e18);
        assertLe(model.getBorrowRate(a), model.getBorrowRate(b));
    }

    function test_RevertOnBadParameters() public {
        vm.expectRevert(InterestRateModel.InvalidOptimalUtilization.selector);
        new InterestRateModel(0, 0.04e18, 0.6e18, 0, 0.1e18);
        vm.expectRevert(InterestRateModel.InvalidOptimalUtilization.selector);
        new InterestRateModel(0, 0.04e18, 0.6e18, 1e18 + 1, 0.1e18);
        vm.expectRevert(InterestRateModel.InvalidReserveFactor.selector);
        new InterestRateModel(0, 0.04e18, 0.6e18, 0.9e18, 1e18);
        vm.expectRevert(InterestRateModel.RateTooHigh.selector);
        new InterestRateModel(1e18, 4e18, 5e18 + 1, 0.9e18, 0.1e18);
    }
}

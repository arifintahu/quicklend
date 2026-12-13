// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { FixedPointMathLib } from "solady/utils/FixedPointMathLib.sol";

import { IInterestRateModel } from "../interfaces/IInterestRateModel.sol";

/**
 * @title InterestRateModel
 * @notice Kinked ("jump rate") borrow curve. Below `OPTIMAL_UTILIZATION` the rate rises gently by
 *         `SLOPE_1`; above it, steeply by `SLOPE_2`, so lenders are paid to keep cash in the pool and
 *         borrowers are pushed to repay when liquidity runs short.
 *
 *         rate(u) = BASE_RATE + u / U_opt * SLOPE_1                            for u <= U_opt
 *                 = BASE_RATE + SLOPE_1 + (u - U_opt) / (1 - U_opt) * SLOPE_2  for u >  U_opt
 *
 * @dev All values are WAD annual rates. Parameters are immutable: change a market's curve by
 *      deploying a new model. With OPTIMAL_UTILIZATION = 1e18 the curve is linear.
 */
contract InterestRateModel is IInterestRateModel {
    using FixedPointMathLib for uint256;

    uint256 private constant WAD = 1e18;
    /// @notice Upper bound on BASE_RATE + SLOPE_1 + SLOPE_2 (1,000% APR), a guard against typos.
    uint256 public constant MAX_BORROW_RATE = 10e18;

    uint256 public immutable BASE_RATE;
    uint256 public immutable SLOPE_1;
    uint256 public immutable SLOPE_2;
    uint256 public immutable OPTIMAL_UTILIZATION;
    /// @notice Share of interest kept as protocol reserves.
    uint256 public immutable RESERVE_FACTOR;

    error InvalidOptimalUtilization();
    error InvalidReserveFactor();
    error RateTooHigh();

    constructor(uint256 baseRate, uint256 slope1, uint256 slope2, uint256 optimalUtilization, uint256 reserveFactor) {
        if (optimalUtilization == 0 || optimalUtilization > WAD) revert InvalidOptimalUtilization();
        if (reserveFactor >= WAD) revert InvalidReserveFactor();
        if (baseRate + slope1 + slope2 > MAX_BORROW_RATE) revert RateTooHigh();
        BASE_RATE = baseRate;
        SLOPE_1 = slope1;
        SLOPE_2 = slope2;
        OPTIMAL_UTILIZATION = optimalUtilization;
        RESERVE_FACTOR = reserveFactor;
    }

    /// @inheritdoc IInterestRateModel
    function getUtilization(uint256 totalBorrowed, uint256 totalSupplied) public pure returns (uint256) {
        if (totalSupplied == 0) return 0;
        uint256 utilization = totalBorrowed.divWad(totalSupplied);
        return utilization > WAD ? WAD : utilization;
    }

    /// @inheritdoc IInterestRateModel
    function getBorrowRate(uint256 utilization) public view returns (uint256) {
        if (utilization > WAD) utilization = WAD;
        if (utilization <= OPTIMAL_UTILIZATION) {
            return BASE_RATE + FixedPointMathLib.mulDiv(utilization, SLOPE_1, OPTIMAL_UTILIZATION);
        }
        uint256 excess = utilization - OPTIMAL_UTILIZATION;
        return BASE_RATE + SLOPE_1 + FixedPointMathLib.mulDiv(excess, SLOPE_2, WAD - OPTIMAL_UTILIZATION);
    }

    /// @inheritdoc IInterestRateModel
    function getSupplyRate(uint256 borrowRate, uint256 utilization) public view returns (uint256) {
        // SupplyRate = BorrowRate * Utilization * (1 - ReserveFactor)
        return borrowRate.mulWad(utilization).mulWad(WAD - RESERVE_FACTOR);
    }

    /// @inheritdoc IInterestRateModel
    function getRates(uint256 totalBorrowed, uint256 totalSupplied)
        external
        view
        returns (uint256 borrowRate, uint256 supplyRate)
    {
        uint256 utilization = getUtilization(totalBorrowed, totalSupplied);
        borrowRate = getBorrowRate(utilization);
        supplyRate = getSupplyRate(borrowRate, utilization);
    }
}

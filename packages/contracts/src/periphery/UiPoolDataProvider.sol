// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import { LendingPool } from "../core/LendingPool.sol";
import { InterestRateModel } from "../core/InterestRateModel.sol";
import { IERC20Metadata } from "@openzeppelin/contracts/token/ERC20/extensions/IERC20Metadata.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { FixedPointMathLib } from "solady/utils/FixedPointMathLib.sol";

import { IUiPoolDataProvider } from "../interfaces/IUiPoolDataProvider.sol";

contract UiPoolDataProvider is IUiPoolDataProvider {
    using FixedPointMathLib for uint256;

    /**
     * @inheritdoc IUiPoolDataProvider
     */
    function getMarketData(LendingPool pool) external view returns (AggregatedMarketData[] memory) {
        address[] memory assets = pool.getMarketList();
        AggregatedMarketData[] memory data = new AggregatedMarketData[](assets.length);

        for (uint256 i = 0; i < assets.length; i++) {
            data[i] = _buildMarketData(pool, assets[i]);
        }
        return data;
    }

    /**
     * @dev Builds market data for a single asset.
     */
    function _buildMarketData(LendingPool pool, address asset) internal view returns (AggregatedMarketData memory) {
        (bool isListed, uint256 ltv, uint256 liqThreshold,, InterestRateModel irModel,,,,,) = pool.markets(asset);

        if (!isListed) {
            return AggregatedMarketData({
                asset: address(0),
                symbol: "",
                decimals: 0,
                ltv: 0,
                liqThreshold: 0,
                supplyRate: 0,
                borrowRate: 0,
                totalSupplied: 0,
                totalBorrowed: 0,
                availableLiquidity: 0,
                priceUsd: 0,
                supplyCap: 0,
                borrowCap: 0,
                borrowFrozen: false
            });
        }

        (uint256 supplyCap, uint256 borrowCap, bool borrowFrozen) = pool.marketConfig(asset);
        // Totals with interest up to this block, so rates and sizes are current even in quiet markets.
        (uint256 totalSupplied, uint256 totalBorrowed,,) = pool.accruedMarketState(asset);

        // Get Rates
        uint256 utilization = irModel.getUtilization(totalBorrowed, totalSupplied);
        uint256 borrowRate = irModel.getBorrowRate(utilization);

        return AggregatedMarketData({
            asset: asset,
            symbol: IERC20Metadata(asset).symbol(),
            decimals: IERC20Metadata(asset).decimals(),
            ltv: ltv,
            liqThreshold: liqThreshold,
            supplyRate: irModel.getSupplyRate(borrowRate, utilization),
            borrowRate: borrowRate,
            totalSupplied: totalSupplied,
            totalBorrowed: totalBorrowed,
            availableLiquidity: IERC20(asset).balanceOf(address(pool)),
            priceUsd: _tryPrice(pool, asset),
            supplyCap: supplyCap,
            borrowCap: borrowCap,
            borrowFrozen: borrowFrozen
        });
    }

    /// @dev A stale or missing feed for one asset must not break the whole market listing.
    function _tryPrice(LendingPool pool, address asset) internal view returns (uint256) {
        try pool.oracle().getAssetPrice(asset) returns (uint256 price) {
            return price;
        } catch {
            return 0;
        }
    }

    /**
     * @inheritdoc IUiPoolDataProvider
     */
    function getUserData(LendingPool pool, address user) external view returns (UserPositionData[] memory) {
        address[] memory assets = pool.getMarketList();
        UserPositionData[] memory data = new UserPositionData[](assets.length);

        for (uint256 i = 0; i < assets.length; i++) {
            address asset = assets[i];

            // Underlying amounts (qToken shares converted at the current exchange rate)
            uint256 supplyBal = pool.balanceOfUnderlying(asset, user);
            uint256 borrowBal = pool.borrowBalance(asset, user);

            data[i] = UserPositionData({
                asset: asset,
                symbol: IERC20Metadata(asset).symbol(),
                suppliedBalance: supplyBal,
                borrowedBalance: borrowBal,
                isCollateral: pool.userCollateralEnabled(asset, user)
            });
        }
        return data;
    }
}

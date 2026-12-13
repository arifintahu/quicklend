import { MarketData } from '@/hooks/useMarkets';
import { UserPosition } from '@/hooks/useUserPositions';

export interface HealthFactorData {
    healthFactor: number;
    totalCollateralUSD: number;
    totalDebtUSD: number;
    netAPY: number;
    borrowPowerUsed: number;
    liquidationPrice?: number;
}

export const calculateHealthFactor = (
    markets: MarketData[],
    positions: UserPosition[]
): HealthFactorData => {
    let totalCollateralUSD = 0;
    let totalDebtUSD = 0;
    let totalCollateralWeighted = 0; // Collateral * LiquidationThreshold

    positions.forEach((pos) => {
        // Real data uses 'symbol'
        const market = markets.find((m) => m.symbol === pos.symbol);
        if (!market) return;

        const supplyUSD = pos.suppliedAmount * market.price;
        const borrowUSD = pos.borrowedAmount * market.price;

        if (pos.isCollateral) {
            totalCollateralUSD += supplyUSD;
            totalCollateralWeighted += supplyUSD * market.liquidationThreshold;
        }

        totalDebtUSD += borrowUSD;
    });

    // Avoid division by zero
    const healthFactor = totalDebtUSD === 0 ? 100 : totalCollateralWeighted / totalDebtUSD;

    // Calculate Net APY: (supplyIncome - borrowCost) / equity
    let supplyIncome = 0;
    let borrowCost = 0;

    positions.forEach((pos) => {
        const market = markets.find((m) => m.symbol === pos.symbol);
        if (!market) return;

        if (pos.isCollateral) {
            supplyIncome += (pos.suppliedAmount * market.price) * market.supplyAPY;
        }
        borrowCost += (pos.borrowedAmount * market.price) * market.borrowAPY;
    });

    const equity = totalCollateralUSD - totalDebtUSD;
    const netAPY = equity > 0 ? (supplyIncome - borrowCost) / equity : 0;

    // Borrow Power Used
    const maxBorrow = positions.reduce((acc, pos) => {
        const market = markets.find((m) => m.symbol === pos.symbol);
        if (pos.isCollateral && market) {
            return acc + (pos.suppliedAmount * market.price * market.ltv);
        }
        return acc;
    }, 0);

    const borrowPowerUsed = maxBorrow === 0 ? 0 : totalDebtUSD / maxBorrow;

    // Calculate Mock Liquidation Price for ETH (Main Collateral assumption)
    // This is a simplification and might need adjustment for multi-collateral
    let liquidationPrice = 0;

    // Try to find a major collateral to calculate liquidation price for
    const mainCollateral = positions.find(p => p.isCollateral && p.suppliedAmount > 0);

    if (mainCollateral && totalDebtUSD > 0) {
        const market = markets.find(m => m.symbol === mainCollateral.symbol);
        if (market) {
            const otherCollateralWeighted = totalCollateralWeighted - (mainCollateral.suppliedAmount * market.price * market.liquidationThreshold);

            if (otherCollateralWeighted < totalDebtUSD) {
                // Price where: (Price * Amount * Threshold) + OtherWeighted = Debt
                // Price = (Debt - OtherWeighted) / (Amount * Threshold)
                liquidationPrice = (totalDebtUSD - otherCollateralWeighted) / (mainCollateral.suppliedAmount * market.liquidationThreshold);
            }
        }
    }

    return {
        healthFactor,
        totalCollateralUSD,
        totalDebtUSD,
        netAPY,
        borrowPowerUsed,
        liquidationPrice: liquidationPrice > 0 ? liquidationPrice : undefined
    };
};

/** Keeps the UI's withdraw limit slightly inside the on-chain limit (price drift, rounding). */
const WITHDRAW_SAFETY_MARGIN = 0.995;

/**
 * Max amount of `asset` the user can withdraw. Mirrors LendingPool.withdraw: collateral withdrawals
 * must keep the account within its LTV (not the liquidation threshold); non-collateral is free.
 */
export const calculateMaxWithdraw = (
    markets: MarketData[],
    positions: UserPosition[],
    asset: MarketData
): number => {
    const pos = positions.find((p) => p.symbol === asset.symbol);
    if (!pos || pos.suppliedAmount <= 0) return 0;
    if (!pos.isCollateral) return pos.suppliedAmount;

    let borrowCapacityUsd = 0;
    let debtUsd = 0;
    positions.forEach((p) => {
        const market = markets.find((m) => m.symbol === p.symbol);
        if (!market) return;
        if (p.isCollateral) borrowCapacityUsd += p.suppliedAmount * market.price * market.ltv;
        debtUsd += p.borrowedAmount * market.price;
    });

    if (debtUsd === 0 || asset.ltv === 0) return pos.suppliedAmount;
    if (asset.price <= 0) return 0;

    const excessUsd = borrowCapacityUsd - debtUsd;
    if (excessUsd <= 0) return 0;
    return Math.min(pos.suppliedAmount, (excessUsd / (asset.price * asset.ltv)) * WITHDRAW_SAFETY_MARGIN);
};

/** True when the entered amount covers the whole balance, so the tx should use the contract's `max` path. */
export const isFullAmount = (amount: number, total: number): boolean => total > 0 && amount >= total * (1 - 1e-9);

/** Plain decimal string for parseUnits (Number#toString would give "1e-7" for small values). */
export const toDecimalString = (amount: number, decimals: number): string =>
    amount.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: Math.min(decimals, 20) });

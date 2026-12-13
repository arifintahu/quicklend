import { formatUnits } from 'viem';
import { MarketData } from '@/hooks/useMarkets';
import type { ActionType } from '@/components/organisms/ActionCard';
import { UserPosition } from '@/hooks/useUserPositions';

export interface HealthFactorData {
    healthFactor: number;
    totalCollateralUSD: number;
    totalDebtUSD: number;
    netAPY: number;
    borrowPowerUsed: number;
    liquidationPrice?: number;
    /** Symbol of the collateral asset `liquidationPrice` refers to. */
    liquidationAsset?: string;
    /** Every supplied asset, collateral or not. */
    totalSuppliedUSD: number;
    /** Most the account can owe: collateral weighted by LTV. */
    borrowLimitUSD: number;
}

export const calculateHealthFactor = (
    markets: MarketData[],
    positions: UserPosition[]
): HealthFactorData => {
    let totalCollateralUSD = 0;
    let totalSuppliedUSD = 0;
    let totalDebtUSD = 0;
    let totalCollateralWeighted = 0; // Collateral * LiquidationThreshold

    positions.forEach((pos) => {
        // Real data uses 'symbol'
        const market = markets.find((m) => m.symbol === pos.symbol);
        if (!market) return;

        const supplyUSD = pos.suppliedAmount * market.price;
        const borrowUSD = pos.borrowedAmount * market.price;
        totalSuppliedUSD += supplyUSD;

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
    let liquidationAsset: string | undefined;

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
                liquidationAsset = market.symbol;
            }
        }
    }

    return {
        healthFactor,
        totalCollateralUSD,
        totalDebtUSD,
        netAPY,
        borrowPowerUsed,
        liquidationPrice: liquidationPrice > 0 ? liquidationPrice : undefined,
        liquidationAsset: liquidationPrice > 0 ? liquidationAsset : undefined,
        totalSuppliedUSD,
        borrowLimitUSD: maxBorrow,
    };
};

export type HealthZone = 'safe' | 'caution' | 'liquidation';

/** Health factor at and above which the dashboard calls a position safe. */
export const SAFE_HEALTH_FACTOR = 1.5;

/** Liquidation below 1, caution from 1 to 1.5, safe above. */
export const healthZone = (healthFactor: number): HealthZone =>
    healthFactor < 1 ? 'liquidation' : healthFactor < SAFE_HEALTH_FACTOR ? 'caution' : 'safe';

/**
 * Share of its value (0..1) the collateral can lose, with the debt unchanged, before the health
 * factor reaches 1. Exact for that scenario, whatever the mix of collateral: HF scales linearly
 * with collateral value.
 */
export const collateralRunway = (healthFactor: number): number =>
    healthFactor <= 1 ? 0 : 1 - 1 / healthFactor;

/** Health factor after the collateral loses `drop` (0..1) of its value, debt unchanged. */
export const healthFactorAfterDrop = (healthFactor: number, drop: number): number =>
    healthFactor * (1 - Math.min(1, Math.max(0, drop)));

/** A market's kinked rate curve; annual rates as decimals (APR). */
export interface RateCurve {
    baseRate: number;
    slope1: number;
    slope2: number;
    /** Utilization (0..1] where the curve kinks. */
    optimalUtilization: number;
}

/** Borrow APR at a utilization, mirroring InterestRateModel.getBorrowRate. */
export const borrowRateAt = (u: number, curve: RateCurve): number => {
    const used = Math.min(1, Math.max(0, u));
    const { baseRate, slope1, slope2, optimalUtilization: kink } = curve;
    if (used <= kink) return baseRate + (used * slope1) / kink;
    return baseRate + slope1 + ((used - kink) * slope2) / (1 - kink);
};

export interface CollateralToggleImpact {
    hasDebt: boolean;
    /** Health factor after the toggle. */
    healthFactor: number;
    /** False when the contract would reject it: debt above the borrow limit (LTV) afterwards. */
    allowed: boolean;
}

/** Effect of turning collateral off for `symbol`. Mirrors LendingPool: the check uses LTV, not the liquidation threshold. */
export const collateralToggleImpact = (
    markets: MarketData[],
    positions: UserPosition[],
    symbol: string
): CollateralToggleImpact => {
    const after = calculateHealthFactor(
        markets,
        positions.map((p) => (p.symbol === symbol ? { ...p, isCollateral: false } : p))
    );
    const hasDebt = positions.some((p) => p.borrowedAmount > 0);
    return {
        hasDebt,
        healthFactor: after.healthFactor,
        allowed: !hasDebt || after.totalDebtUSD <= after.borrowLimitUSD,
    };
};

/** Share of a market's supply that is lent out. */
export const utilization = (market: Pick<MarketData, 'totalSupplied' | 'totalBorrowed'>): number =>
    market.totalSupplied > 0 ? market.totalBorrowed / market.totalSupplied : 0;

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

/** Keeps the UI's borrow limit slightly inside the on-chain limit (price drift, interest accrued). */
const BORROW_SAFETY_MARGIN = 0.995;

/**
 * Max amount of `asset` the user can borrow. Mirrors LendingPool.borrow: total debt must stay
 * within the borrow limit (collateral weighted by LTV), and the market's liquidity and cap.
 */
export const calculateMaxBorrow = (
    health: Pick<HealthFactorData, 'borrowLimitUSD' | 'totalDebtUSD'>,
    asset: MarketData
): number => {
    if (asset.price <= 0) return 0;
    const roomUsd = Math.max(0, health.borrowLimitUSD - health.totalDebtUSD);
    return Math.min(
        asset.availableLiquidity,
        (roomUsd / asset.price) * BORROW_SAFETY_MARGIN,
        remainingUnderCap(asset.borrowCap, asset.totalBorrowed)
    );
};

/** True when the entered amount covers the whole balance, so the tx should use the contract's `max` path. */
export const isFullAmount = (amount: number, total: number): boolean => total > 0 && amount >= total * (1 - 1e-9);

/** Plain decimal string for parseUnits (Number#toString would give "1e-7" for small values). */
export const toDecimalString = (amount: number, decimals: number): string =>
    amount.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: Math.min(decimals, 20) });

/** Raw `UiPoolDataProvider.getMarketData` entry. */
export interface RawMarketData {
    asset: `0x${string}`;
    symbol: string;
    decimals: number;
    ltv: bigint;
    liqThreshold: bigint;
    supplyRate: bigint;
    borrowRate: bigint;
    totalSupplied: bigint;
    totalBorrowed: bigint;
    availableLiquidity: bigint;
    priceUsd: bigint;
    supplyCap: bigint;
    borrowCap: bigint;
    borrowFrozen: boolean;
}

/**
 * The contracts quote simple annual rates (APR) and compound them on every interaction, which is
 * close to continuous compounding: APY = e^APR - 1.
 */
export const aprToApy = (apr: number): number => Math.expm1(apr);

export const toMarketData = (raw: RawMarketData): MarketData => {
    const units = (value: bigint) => Number(formatUnits(value, raw.decimals));
    const wad = (value: bigint) => Number(formatUnits(value, 18));
    return {
        asset: raw.asset,
        symbol: raw.symbol,
        decimals: raw.decimals,
        ltv: wad(raw.ltv),
        liquidationThreshold: wad(raw.liqThreshold),
        supplyAPY: aprToApy(wad(raw.supplyRate)),
        borrowAPY: aprToApy(wad(raw.borrowRate)),
        totalSupplied: units(raw.totalSupplied),
        totalBorrowed: units(raw.totalBorrowed),
        availableLiquidity: units(raw.availableLiquidity),
        price: wad(raw.priceUsd),
        priceAvailable: raw.priceUsd > 0n,
        supplyCap: raw.supplyCap > 0n ? units(raw.supplyCap) : null,
        borrowCap: raw.borrowCap > 0n ? units(raw.borrowCap) : null,
        borrowFrozen: raw.borrowFrozen,
    };
};

/** Room left under a cap (token units); Infinity when there is no cap. */
export const remainingUnderCap = (cap: number | null, used: number): number =>
    cap === null ? Infinity : Math.max(0, cap - used);

/**
 * Why an action cannot go through right now, mirroring the contract's checks, or null if it can.
 * `allPricesAvailable` covers every market the user is exposed to: with debt, the pool prices all
 * of them for borrow and withdraw.
 */
export const getActionBlockedReason = (
    action: ActionType,
    asset: MarketData,
    ctx: { hasDebt: boolean; allPricesAvailable: boolean }
): string | null => {
    if (action === 'borrow') {
        if (asset.borrowFrozen) return `Borrowing ${asset.symbol} is paused by the protocol for now.`;
        if (!asset.priceAvailable || !ctx.allPricesAvailable)
            return 'A price feed is unavailable, so borrowing is disabled until it recovers.';
        if (remainingUnderCap(asset.borrowCap, asset.totalBorrowed) <= 0)
            return `The ${asset.symbol} borrow cap has been reached.`;
    }
    if (action === 'supply' && remainingUnderCap(asset.supplyCap, asset.totalSupplied) <= 0) {
        return `The ${asset.symbol} supply cap has been reached.`;
    }
    if (action === 'withdraw' && ctx.hasDebt && !ctx.allPricesAvailable) {
        return 'A price feed is unavailable. Repay your debt to withdraw, or try again when it recovers.';
    }
    return null;
};

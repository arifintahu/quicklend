import { describe, it, expect } from 'vitest';
import {
    aprToApy,
    getActionBlockedReason,
    remainingUnderCap,
    toMarketData,
    type RawMarketData,
} from '../calculations';
import { formatUsdValue } from '../utils';

const raw: RawMarketData = {
    asset: '0x1111111111111111111111111111111111111111',
    symbol: 'USDC',
    decimals: 6,
    ltv: 800000000000000000n,
    liqThreshold: 850000000000000000n,
    supplyRate: 36000000000000000n, // 3.6% APR
    borrowRate: 40000000000000000n, // 4% APR
    totalSupplied: 1_000_000_000_000n, // 1,000,000 USDC
    totalBorrowed: 900_000_000_000n,
    availableLiquidity: 100_000_000_000n,
    priceUsd: 1_000000000000000000n,
    supplyCap: 50_000_000_000_000n, // 50M
    borrowCap: 0n,
    borrowFrozen: false,
};

describe('aprToApy', () => {
    it('compounds continuously', () => {
        expect(aprToApy(0)).toBe(0);
        expect(aprToApy(0.04)).toBeCloseTo(0.040811, 6);
        expect(aprToApy(0.6)).toBeCloseTo(0.822119, 6);
    });
});

describe('toMarketData', () => {
    it('converts units, APR to APY and caps', () => {
        const m = toMarketData(raw);
        expect(m.ltv).toBe(0.8);
        expect(m.totalSupplied).toBe(1_000_000);
        expect(m.borrowAPY).toBeCloseTo(aprToApy(0.04), 10);
        expect(m.supplyAPY).toBeGreaterThan(0.036);
        expect(m.supplyCap).toBe(50_000_000);
        expect(m.borrowCap).toBeNull();
        expect(m.priceAvailable).toBe(true);
    });

    it('flags an unreadable price feed', () => {
        const m = toMarketData({ ...raw, priceUsd: 0n });
        expect(m.price).toBe(0);
        expect(m.priceAvailable).toBe(false);
        expect(formatUsdValue(10, m)).toBe('—');
        expect(formatUsdValue(10, toMarketData(raw))).toBe('$10.00');
    });
});

describe('remainingUnderCap', () => {
    it('is unlimited without a cap and never negative', () => {
        expect(remainingUnderCap(null, 5)).toBe(Infinity);
        expect(remainingUnderCap(100, 40)).toBe(60);
        expect(remainingUnderCap(100, 140)).toBe(0);
    });
});

describe('getActionBlockedReason', () => {
    const ok = { hasDebt: false, allPricesAvailable: true };
    const market = toMarketData(raw);

    it('allows normal actions', () => {
        for (const action of ['supply', 'withdraw', 'borrow', 'repay'] as const) {
            expect(getActionBlockedReason(action, market, ok)).toBeNull();
        }
    });

    it('blocks borrowing a frozen market but not repaying it', () => {
        const frozen = { ...market, borrowFrozen: true };
        expect(getActionBlockedReason('borrow', frozen, ok)).toMatch(/paused/);
        expect(getActionBlockedReason('repay', frozen, ok)).toBeNull();
    });

    it('blocks actions past a cap', () => {
        expect(getActionBlockedReason('supply', { ...market, supplyCap: 1_000_000 }, ok)).toMatch(/supply cap/);
        expect(getActionBlockedReason('borrow', { ...market, borrowCap: 900_000 }, ok)).toMatch(/borrow cap/);
    });

    it('needs prices to borrow, and to withdraw only when in debt', () => {
        const noPrices = { hasDebt: true, allPricesAvailable: false };
        expect(getActionBlockedReason('borrow', market, noPrices)).toMatch(/price feed/);
        expect(getActionBlockedReason('withdraw', market, noPrices)).toMatch(/Repay/);
        expect(getActionBlockedReason('withdraw', market, { hasDebt: false, allPricesAvailable: false })).toBeNull();
        expect(getActionBlockedReason('repay', market, noPrices)).toBeNull();
    });
});

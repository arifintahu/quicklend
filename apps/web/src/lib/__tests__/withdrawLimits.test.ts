import { describe, it, expect } from 'vitest';
import { calculateHealthFactor, calculateMaxBorrow, calculateMaxWithdraw, isFullAmount, toDecimalString } from '../calculations';
import type { MarketData } from '@/hooks/useMarkets';
import type { UserPosition } from '@/hooks/useUserPositions';

const market = (symbol: string, price: number, ltv: number): MarketData => ({
    asset: '0x1111111111111111111111111111111111111111',
    symbol,
    decimals: 18,
    ltv,
    liquidationThreshold: ltv + 0.05,
    supplyAPY: 0,
    borrowAPY: 0,
    totalSupplied: 0,
    totalBorrowed: 0,
    availableLiquidity: 0,
    price,
    priceAvailable: true,
    supplyCap: null,
    borrowCap: null,
    borrowFrozen: false,
});
const usdc = market('USDC', 1, 0.8);
const weth = market('WETH', 2000, 0.75);
const pos = (symbol: string, supplied: number, borrowed: number, isCollateral = true): UserPosition => ({
    asset: '0x1111111111111111111111111111111111111111',
    symbol,
    suppliedAmount: supplied,
    borrowedAmount: borrowed,
    isCollateral,
});

describe('calculateMaxWithdraw', () => {
    it('allows the full balance without debt', () => {
        expect(calculateMaxWithdraw([usdc], [pos('USDC', 1000, 0)], usdc)).toBe(1000);
    });

    it('allows the full balance of non-collateral even with debt', () => {
        const positions = [pos('USDC', 1000, 0, false), pos('WETH', 1, 0.5)];
        expect(calculateMaxWithdraw([usdc, weth], positions, usdc)).toBe(1000);
    });

    it('limits collateral withdrawals by LTV, not liquidation threshold', () => {
        // 10,000 USDC at 80% LTV = 8,000 capacity; 6,000 debt -> 2,000 / 0.8 = 2,500 withdrawable (minus margin)
        const positions = [pos('USDC', 10_000, 0), pos('WETH', 0, 3)];
        const max = calculateMaxWithdraw([usdc, weth], positions, usdc);
        expect(max).toBeLessThan(2500);
        expect(max).toBeGreaterThan(2480);
    });

    it('returns 0 when already above the LTV limit', () => {
        const positions = [pos('USDC', 10_000, 0), pos('WETH', 0, 4.1)];
        expect(calculateMaxWithdraw([usdc, weth], positions, usdc)).toBe(0);
    });
});

describe('isFullAmount / toDecimalString', () => {
    it('detects a full-balance entry', () => {
        expect(isFullAmount(12.5, 12.5)).toBe(true);
        expect(isFullAmount(12.4, 12.5)).toBe(false);
        expect(isFullAmount(0, 0)).toBe(false);
    });

    it('never produces exponent notation', () => {
        expect(toDecimalString(1e-7, 18)).toBe('0.0000001');
        expect(toDecimalString(1234567.5, 6)).toBe('1234567.5');
    });
});

describe('calculateMaxBorrow', () => {
    // 2 WETH at $2,500 (LTV 75%): $5,000 collateral, $3,750 borrow limit.
    const weth = market('WETH', 2500, 0.75);
    const usdc = { ...market('USDC', 1, 0.8), availableLiquidity: 1_000_000 };
    const supply: UserPosition = { asset: weth.asset, symbol: 'WETH', suppliedAmount: 2, borrowedAmount: 0, isCollateral: true };
    const health = (positions: UserPosition[]) => calculateHealthFactor([weth, usdc], positions);

    it('limits borrowing by LTV on the collateral, not the whole collateral value', () => {
        const max = calculateMaxBorrow(health([supply]), usdc);
        expect(max).toBeLessThanOrEqual(3750);
        expect(max).toBeGreaterThan(3700);
    });

    it('subtracts existing debt from the limit', () => {
        const debt: UserPosition = { asset: usdc.asset, symbol: 'USDC', suppliedAmount: 0, borrowedAmount: 3000, isCollateral: false };
        const max = calculateMaxBorrow(health([supply, debt]), usdc);
        expect(max).toBeLessThanOrEqual(750);
        expect(max).toBeGreaterThan(740);
    });

    it('never lets the projected debt exceed the borrow limit', () => {
        const h = health([supply]);
        expect(h.totalDebtUSD + calculateMaxBorrow(h, usdc) * usdc.price).toBeLessThan(h.borrowLimitUSD);
    });

    it('is 0 at or over the limit, or without a price', () => {
        const debt: UserPosition = { asset: usdc.asset, symbol: 'USDC', suppliedAmount: 0, borrowedAmount: 4000, isCollateral: false };
        expect(calculateMaxBorrow(health([supply, debt]), usdc)).toBe(0);
        expect(calculateMaxBorrow(health([supply]), { ...usdc, price: 0 })).toBe(0);
    });

    it('is capped by liquidity and the borrow cap', () => {
        expect(calculateMaxBorrow(health([supply]), { ...usdc, availableLiquidity: 100 })).toBe(100);
        expect(calculateMaxBorrow(health([supply]), { ...usdc, borrowCap: 500, totalBorrowed: 450 })).toBe(50);
    });
});

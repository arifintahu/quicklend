import { describe, it, expect } from 'vitest';
import { cn, describeActivity, describeEvent, formatAmount, formatCurrency, formatPercentage, formatTokenAmount } from '../utils';

describe('cn (className utility)', () => {
    it('merges class names', () => {
        expect(cn('text-white', 'font-bold')).toBe('text-white font-bold');
    });

    it('handles conditional classes', () => {
        expect(cn('base', false && 'hidden', 'visible')).toBe('base visible');
    });

    it('deduplicates tailwind classes', () => {
        const result = cn('text-red-500', 'text-blue-500');
        expect(result).toBe('text-blue-500');
    });
});

describe('formatCurrency', () => {
    it('formats positive values', () => {
        expect(formatCurrency(1234.56)).toBe('$1,234.56');
    });

    it('formats zero', () => {
        expect(formatCurrency(0)).toBe('$0.00');
    });

    it('formats large numbers', () => {
        expect(formatCurrency(1_000_000)).toBe('$1,000,000.00');
    });

    it('formats small decimal values', () => {
        expect(formatCurrency(0.01)).toBe('$0.01');
    });

    it('formats negative values', () => {
        const result = formatCurrency(-500);
        expect(result).toContain('500.00');
    });
});

describe('formatPercentage', () => {
    it('formats decimal as percentage', () => {
        expect(formatPercentage(0.05)).toBe('5.00%');
    });

    it('formats zero', () => {
        expect(formatPercentage(0)).toBe('0.00%');
    });

    it('formats 100%', () => {
        expect(formatPercentage(1)).toBe('100.00%');
    });

    it('formats small percentages', () => {
        expect(formatPercentage(0.001)).toBe('0.10%');
    });
});

describe('formatTokenAmount', () => {
    it('formats base units with the token decimals', () => {
        expect(formatTokenAmount('10000000000', 6)).toBe('10,000');
        expect(formatTokenAmount('1500000000000000000', 18)).toBe('1.5');
    });

    it('falls back to the raw value or a dash', () => {
        expect(formatTokenAmount('123', undefined)).toBe('123');
        expect(formatTokenAmount(null, 6)).toBe('-');
        expect(formatTokenAmount('not-a-number', 6)).toBe('not-a-number');
    });
});

describe('describeEvent', () => {
    it('labels internal event names and passes others through', () => {
        expect(describeEvent('qTokenTransferIn')).toBe('Received qTokens');
        expect(describeEvent('ReserveUsedAsCollateralEnabled')).toBe('Collateral on');
        expect(describeEvent('Supply')).toBe('Supply');
    });
});

describe('formatAmount', () => {
    it('groups thousands and keeps up to 4 decimals', () => {
        expect(formatAmount(4665)).toBe('4,665');
        expect(formatAmount(0.0625)).toBe('0.0625');
        expect(formatAmount(2.123456)).toBe('2.1235');
    });
});

describe('describeActivity', () => {
    it('writes pool actions as plain sentences', () => {
        expect(describeActivity('Supply', '1,200', 'USDC')).toBe('You supplied 1,200 USDC');
        expect(describeActivity('Withdraw', '0.5', 'WETH')).toBe('You withdrew 0.5 WETH');
        expect(describeActivity('Borrow', '10', 'USDC')).toBe('You borrowed 10 USDC');
        expect(describeActivity('Repay', '10', 'USDC')).toBe('You repaid 10 USDC');
    });

    it('describes collateral switches without an amount', () => {
        expect(describeActivity('ReserveUsedAsCollateralEnabled', '-', 'WETH')).toBe('You turned on WETH as collateral');
        expect(describeActivity('ReserveUsedAsCollateralDisabled', '-', 'WETH')).toBe('You turned off WETH as collateral');
    });

    it('falls back to the event label for everything else', () => {
        expect(describeActivity('Liquidate', '5', 'USDC')).toBe('Liquidation · 5 USDC');
        expect(describeActivity('qTokenTransferOut', '1', 'WETH')).toBe('Sent qTokens · 1 WETH');
    });
});

import { describe, it, expect } from 'vitest';
import {
    calculateHealthFactor,
    collateralRunway,
    healthFactorAfterDrop,
    healthZone,
    utilization,
    borrowRateAt,
    collateralToggleImpact,
} from '../calculations';
import type { MarketData } from '@/hooks/useMarkets';
import type { UserPosition } from '@/hooks/useUserPositions';

// Test fixtures
const mockMarkets: MarketData[] = [
    {
        asset: '0x1111111111111111111111111111111111111111',
        symbol: 'USDC',
        decimals: 6,
        ltv: 0.8,
        liquidationThreshold: 0.85,
        supplyAPY: 0.03,
        borrowAPY: 0.05,
        totalSupplied: 1_000_000,
        totalBorrowed: 500_000,
        availableLiquidity: 500_000,
        price: 1,
        priceAvailable: true,
        supplyCap: null,
        borrowCap: null,
        borrowFrozen: false,
    },
    {
        asset: '0x2222222222222222222222222222222222222222',
        symbol: 'WETH',
        decimals: 18,
        ltv: 0.75,
        liquidationThreshold: 0.8,
        supplyAPY: 0.02,
        borrowAPY: 0.04,
        totalSupplied: 10_000,
        totalBorrowed: 5_000,
        availableLiquidity: 5_000,
        price: 2500,
        priceAvailable: true,
        supplyCap: null,
        borrowCap: null,
        borrowFrozen: false,
    },
    {
        asset: '0x3333333333333333333333333333333333333333',
        symbol: 'WBTC',
        decimals: 8,
        ltv: 0.7,
        liquidationThreshold: 0.75,
        supplyAPY: 0.015,
        borrowAPY: 0.035,
        totalSupplied: 100,
        totalBorrowed: 40,
        availableLiquidity: 60,
        price: 45_000,
        priceAvailable: true,
        supplyCap: null,
        borrowCap: null,
        borrowFrozen: false,
    },
];

describe('calculateHealthFactor', () => {
    it('returns default values with no positions', () => {
        const result = calculateHealthFactor(mockMarkets, []);

        expect(result.healthFactor).toBe(100);
        expect(result.totalCollateralUSD).toBe(0);
        expect(result.totalDebtUSD).toBe(0);
        expect(result.netAPY).toBe(0);
        expect(result.borrowPowerUsed).toBe(0);
        expect(result.liquidationPrice).toBeUndefined();
    });

    it('calculates correctly with supply-only position (no debt)', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 10,
                borrowedAmount: 0,
                isCollateral: true,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        expect(result.totalCollateralUSD).toBe(25_000); // 10 * 2500
        expect(result.totalDebtUSD).toBe(0);
        expect(result.healthFactor).toBe(100); // No debt = max health
        expect(result.borrowPowerUsed).toBe(0);
    });

    it('calculates health factor with collateral and debt', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 10,
                borrowedAmount: 0,
                isCollateral: true,
            },
            {
                asset: '0x1111111111111111111111111111111111111111',
                symbol: 'USDC',
                suppliedAmount: 0,
                borrowedAmount: 10_000,
                isCollateral: false,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        // Collateral: 10 * 2500 = 25,000
        // Weighted: 25,000 * 0.8 (liq threshold) = 20,000
        // Debt: 10,000 * 1 = 10,000
        // HF: 20,000 / 10,000 = 2.0
        expect(result.totalCollateralUSD).toBe(25_000);
        expect(result.totalDebtUSD).toBe(10_000);
        expect(result.healthFactor).toBe(2.0);

        // Borrow power: 25,000 * 0.75 (LTV) = 18,750
        // Used: 10,000 / 18,750 ≈ 0.5333
        expect(result.borrowPowerUsed).toBeCloseTo(0.5333, 3);
    });

    it('calculates netAPY from weighted positions', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 10,
                borrowedAmount: 0,
                isCollateral: true,
            },
            {
                asset: '0x1111111111111111111111111111111111111111',
                symbol: 'USDC',
                suppliedAmount: 0,
                borrowedAmount: 5_000,
                isCollateral: false,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        // supplyIncome = 25,000 * 0.02 = 500
        // borrowCost = 5,000 * 0.05 = 250
        // equity = 25,000 - 5,000 = 20,000
        // netAPY = (500 - 250) / 20,000 = 0.0125
        expect(result.netAPY).toBeCloseTo(0.0125, 4);
    });

    it('returns netAPY=0 when equity is zero or negative', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x1111111111111111111111111111111111111111',
                symbol: 'USDC',
                suppliedAmount: 0,
                borrowedAmount: 10_000,
                isCollateral: false,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        expect(result.netAPY).toBe(0);
    });

    it('calculates liquidation price when applicable', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 10,
                borrowedAmount: 0,
                isCollateral: true,
            },
            {
                asset: '0x1111111111111111111111111111111111111111',
                symbol: 'USDC',
                suppliedAmount: 0,
                borrowedAmount: 15_000,
                isCollateral: false,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        // otherCollateralWeighted = 0 (only WETH is collateral)
        // liqPrice = (15,000 - 0) / (10 * 0.8) = 15,000 / 8 = 1,875
        expect(result.liquidationPrice).toBeCloseTo(1875, 0);
    });

    it('returns undefined liquidation price when not calculable', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 10,
                borrowedAmount: 0,
                isCollateral: true,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        expect(result.liquidationPrice).toBeUndefined();
    });

    it('ignores positions with no matching market', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x9999999999999999999999999999999999999999',
                symbol: 'UNKNOWN',
                suppliedAmount: 1000,
                borrowedAmount: 500,
                isCollateral: true,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        expect(result.totalCollateralUSD).toBe(0);
        expect(result.totalDebtUSD).toBe(0);
    });

    it('handles non-collateral supply positions correctly', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 10,
                borrowedAmount: 0,
                isCollateral: false, // Not used as collateral
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        // Should NOT count as collateral
        expect(result.totalCollateralUSD).toBe(0);
        expect(result.borrowPowerUsed).toBe(0);
    });

    it('handles multi-collateral scenario', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 4,
                borrowedAmount: 0,
                isCollateral: true,
            },
            {
                asset: '0x3333333333333333333333333333333333333333',
                symbol: 'WBTC',
                suppliedAmount: 0.5,
                borrowedAmount: 0,
                isCollateral: true,
            },
            {
                asset: '0x1111111111111111111111111111111111111111',
                symbol: 'USDC',
                suppliedAmount: 0,
                borrowedAmount: 5_000,
                isCollateral: false,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        // Collateral: 4*2500 + 0.5*45000 = 10,000 + 22,500 = 32,500
        expect(result.totalCollateralUSD).toBe(32_500);
        expect(result.totalDebtUSD).toBe(5_000);

        // Weighted: 10,000*0.8 + 22,500*0.75 = 8,000 + 16,875 = 24,875
        // HF: 24,875 / 5,000 = 4.975
        expect(result.healthFactor).toBeCloseTo(4.975, 2);
    });

    it('detects danger zone (health factor < 1)', () => {
        const positions: UserPosition[] = [
            {
                asset: '0x1111111111111111111111111111111111111111',
                symbol: 'USDC',
                suppliedAmount: 1000,
                borrowedAmount: 0,
                isCollateral: true,
            },
            {
                asset: '0x2222222222222222222222222222222222222222',
                symbol: 'WETH',
                suppliedAmount: 0,
                borrowedAmount: 0.5, // 0.5 * 2500 = 1250 debt
                isCollateral: false,
            },
        ];

        const result = calculateHealthFactor(mockMarkets, positions);

        // Collateral: 1000 * 1 = $1000, Weighted: 1000 * 0.85 = $850
        // Debt: 0.5 * 2500 = $1250
        // HF: 850 / 1250 = 0.68
        expect(result.healthFactor).toBeLessThan(1);
        expect(result.healthFactor).toBeCloseTo(0.68, 2);
    });
});

describe('calculateHealthFactor dashboard totals', () => {
    const positions: UserPosition[] = [
        {
            asset: '0x2222222222222222222222222222222222222222',
            symbol: 'WETH',
            suppliedAmount: 2, // $5,000 collateral, LTV 0.75
            borrowedAmount: 0,
            isCollateral: true,
        },
        {
            asset: '0x3333333333333333333333333333333333333333',
            symbol: 'WBTC',
            suppliedAmount: 0.1, // $4,500 supplied, not collateral
            borrowedAmount: 0,
            isCollateral: false,
        },
        {
            asset: '0x1111111111111111111111111111111111111111',
            symbol: 'USDC',
            suppliedAmount: 0,
            borrowedAmount: 1000,
            isCollateral: false,
        },
    ];

    it('counts every supply in totalSuppliedUSD, collateral or not', () => {
        const result = calculateHealthFactor(mockMarkets, positions);
        expect(result.totalSuppliedUSD).toBeCloseTo(9500, 6);
        expect(result.totalCollateralUSD).toBeCloseTo(5000, 6);
    });

    it('derives the borrow limit from collateral only, weighted by LTV', () => {
        const result = calculateHealthFactor(mockMarkets, positions);
        expect(result.borrowLimitUSD).toBeCloseTo(3750, 6);
    });

    it('names the asset its liquidation price refers to', () => {
        const result = calculateHealthFactor(mockMarkets, positions);
        // (1000 - 0) / (2 * 0.8) = 625
        expect(result.liquidationAsset).toBe('WETH');
        expect(result.liquidationPrice).toBeCloseTo(625, 6);
    });

    it('has no liquidation asset without debt', () => {
        const result = calculateHealthFactor(mockMarkets, positions.slice(0, 2));
        expect(result.liquidationAsset).toBeUndefined();
        expect(result.liquidationPrice).toBeUndefined();
    });
});

describe('healthZone', () => {
    it('splits at 1.0 and 1.5', () => {
        expect(healthZone(0.99)).toBe('liquidation');
        expect(healthZone(1)).toBe('caution');
        expect(healthZone(1.49)).toBe('caution');
        expect(healthZone(1.5)).toBe('safe');
        expect(healthZone(100)).toBe('safe');
    });
});

describe('collateralRunway', () => {
    it('is the share of collateral value that can be lost before HF reaches 1', () => {
        expect(collateralRunway(2)).toBeCloseTo(0.5, 10);
        expect(collateralRunway(1.25)).toBeCloseTo(0.2, 10);
    });

    it('is 0 at or below HF 1', () => {
        expect(collateralRunway(1)).toBe(0);
        expect(collateralRunway(0.8)).toBe(0);
    });

    it('lands exactly on HF 1 when that loss is applied', () => {
        for (const hf of [1.01, 1.5, 2.14, 7.3]) {
            expect(healthFactorAfterDrop(hf, collateralRunway(hf))).toBeCloseTo(1, 10);
        }
    });
});

describe('healthFactorAfterDrop', () => {
    it('scales HF by the remaining collateral value', () => {
        expect(healthFactorAfterDrop(2, 0.25)).toBeCloseTo(1.5, 10);
        expect(healthFactorAfterDrop(2, 0)).toBe(2);
    });

    it('matches a full recalculation when collateral prices fall and debt stays', () => {
        const positions: UserPosition[] = [
            { asset: '0x2222222222222222222222222222222222222222', symbol: 'WETH', suppliedAmount: 2, borrowedAmount: 0, isCollateral: true },
            { asset: '0x3333333333333333333333333333333333333333', symbol: 'WBTC', suppliedAmount: 0.05, borrowedAmount: 0, isCollateral: true },
            { asset: '0x1111111111111111111111111111111111111111', symbol: 'USDC', suppliedAmount: 0, borrowedAmount: 3000, isCollateral: false },
        ];
        const before = calculateHealthFactor(mockMarkets, positions).healthFactor;
        const fallen = mockMarkets.map((m) => (m.symbol === 'USDC' ? m : { ...m, price: m.price * 0.7 }));
        const after = calculateHealthFactor(fallen, positions).healthFactor;
        expect(healthFactorAfterDrop(before, 0.3)).toBeCloseTo(after, 10);
    });

    it('clamps the drop to 0..1', () => {
        expect(healthFactorAfterDrop(2, -0.5)).toBe(2);
        expect(healthFactorAfterDrop(2, 1.5)).toBe(0);
    });
});

describe('utilization', () => {
    it('is borrowed over supplied', () => {
        expect(utilization(mockMarkets[0])).toBeCloseTo(0.5, 10);
    });

    it('is 0 for an empty market', () => {
        expect(utilization({ ...mockMarkets[0], totalSupplied: 0, totalBorrowed: 0 })).toBe(0);
    });
});

describe('borrowRateAt', () => {
    // base 0.8%, slope1 6%, slope2 60%, kink 90% (mirrors InterestRateModel.getBorrowRate)
    const curve = { baseRate: 0.008, slope1: 0.06, slope2: 0.6, optimalUtilization: 0.9 };

    it('rises along slope 1 up to the kink', () => {
        expect(borrowRateAt(0, curve)).toBeCloseTo(0.008, 12);
        expect(borrowRateAt(0.45, curve)).toBeCloseTo(0.038, 12);
        expect(borrowRateAt(0.9, curve)).toBeCloseTo(0.068, 12);
    });

    it('rises along slope 2 above the kink', () => {
        expect(borrowRateAt(0.95, curve)).toBeCloseTo(0.368, 12);
        expect(borrowRateAt(1, curve)).toBeCloseTo(0.668, 12);
    });

    it('clamps utilization to 0..1', () => {
        expect(borrowRateAt(1.5, curve)).toBeCloseTo(0.668, 12);
        expect(borrowRateAt(-1, curve)).toBeCloseTo(0.008, 12);
    });

    it('handles a kink at 100%', () => {
        expect(borrowRateAt(1, { ...curve, optimalUtilization: 1 })).toBeCloseTo(0.068, 12);
    });
});

describe('collateralToggleImpact', () => {
    const weth = mockMarkets.find((m) => m.symbol === 'WETH')!;
    const wbtc = mockMarkets.find((m) => m.symbol === 'WBTC')!;
    const wethPos: UserPosition = { asset: weth.asset, symbol: 'WETH', suppliedAmount: 2, borrowedAmount: 0, isCollateral: true }; // $5,000, limit $3,750
    const wbtcPos: UserPosition = { asset: wbtc.asset, symbol: 'WBTC', suppliedAmount: 0.1, borrowedAmount: 0, isCollateral: true }; // $4,500, limit $3,150
    const debt = (usd: number): UserPosition => ({ asset: mockMarkets[0].asset, symbol: 'USDC', suppliedAmount: 0, borrowedAmount: usd, isCollateral: false });

    it('is always allowed without debt', () => {
        const r = collateralToggleImpact(mockMarkets, [wethPos], 'WETH');
        expect(r.allowed).toBe(true);
        expect(r.hasDebt).toBe(false);
    });

    it('is allowed while the debt stays within the remaining borrow limit', () => {
        const r = collateralToggleImpact(mockMarkets, [wethPos, wbtcPos, debt(3000)], 'WBTC');
        expect(r.allowed).toBe(true);
        // WETH alone: 4000 weighted / 3000 debt
        expect(r.healthFactor).toBeCloseTo(4000 / 3000, 10);
    });

    it('is blocked by LTV even when the health factor would stay above 1', () => {
        // Without WBTC: limit $3,750 < debt $3,900, yet HF = 4000 / 3900 > 1
        const r = collateralToggleImpact(mockMarkets, [wethPos, wbtcPos, debt(3900)], 'WBTC');
        expect(r.healthFactor).toBeGreaterThan(1);
        expect(r.allowed).toBe(false);
    });

    it('only changes the named asset', () => {
        const r = collateralToggleImpact(mockMarkets, [wethPos, wbtcPos, debt(1000)], 'WETH');
        // WBTC alone: 0.1 * 45000 * 0.75 = 3375 weighted
        expect(r.healthFactor).toBeCloseTo(3.375, 10);
    });
});

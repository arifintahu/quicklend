import { Type } from '@sinclair/typebox';

export const MarketSchema = Type.Object({
    asset: Type.String({ description: 'ERC-20 token contract address' }),
    symbol: Type.String({ description: 'Token symbol (e.g. USDC)' }),
    decimals: Type.Number({ description: 'Token decimals' }),
    ltv: Type.String({ description: 'Loan-to-value ratio (18-decimal string)' }),
    liqThreshold: Type.String({ description: 'Liquidation threshold (18-decimal string)' }),
    supplyAPY: Type.String({ description: 'Supply APY, compounded (decimal, 0.05 = 5%)' }),
    borrowAPY: Type.String({ description: 'Borrow APY, compounded (decimal, 0.05 = 5%)' }),
    supplyAPR: Type.String({ description: 'Supply APR as quoted by the contract (decimal)' }),
    borrowAPR: Type.String({ description: 'Borrow APR as quoted by the contract (decimal)' }),
    totalSupplied: Type.String({ description: 'Total tokens supplied' }),
    totalBorrowed: Type.String({ description: 'Total tokens borrowed' }),
    availableLiquidity: Type.String({ description: 'Available liquidity' }),
    priceUsd: Type.String({ description: 'Current USD price; "0" when the feed is unavailable' }),
    priceAvailable: Type.Boolean({ description: 'False when the price feed cannot be read (stale or down)' }),
    supplyCap: Type.Union([Type.String(), Type.Null()], { description: 'Supply cap in tokens; null = none' }),
    borrowCap: Type.Union([Type.String(), Type.Null()], { description: 'Borrow cap in tokens; null = none' }),
    borrowFrozen: Type.Boolean({ description: 'True when new borrowing is paused for this market' }),
});

export const MarketsResponseSchema = Type.Object({
    success: Type.Boolean(),
    data: Type.Array(MarketSchema),
    timestamp: Type.String(),
});

export const MarketResponseSchema = Type.Object({
    success: Type.Boolean(),
    data: MarketSchema,
    timestamp: Type.String(),
});

export const AssetParamsSchema = Type.Object({
    asset: Type.String({
        pattern: '^0x[a-fA-F0-9]{40}$',
        description: 'ERC-20 token contract address (hex, 20 bytes)',
    }),
});

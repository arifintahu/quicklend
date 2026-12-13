'use client';

import { useReadContract } from 'wagmi';
import { contracts } from '@/lib/contracts';
import { toMarketData, type RawMarketData } from '@/lib/calculations';

export interface MarketData {
  asset: `0x${string}`;
  symbol: string;
  decimals: number;
  ltv: number;
  liquidationThreshold: number;
  /** Compounded annual yield (APY) for suppliers. */
  supplyAPY: number;
  /** Compounded annual cost (APY) for borrowers. */
  borrowAPY: number;
  totalSupplied: number;
  totalBorrowed: number;
  availableLiquidity: number;
  /** USD price; 0 when the price feed cannot be read (see `priceAvailable`). */
  price: number;
  priceAvailable: boolean;
  /** Token units; null when the market has no cap. */
  supplyCap: number | null;
  borrowCap: number | null;
  borrowFrozen: boolean;
}

export function useMarkets() {
  const { data, isLoading, error, refetch } = useReadContract({
    address: contracts.uiDataProvider.address,
    abi: contracts.uiDataProvider.abi,
    functionName: 'getMarketData',
    args: contracts.lendingPool.address ? [contracts.lendingPool.address] : undefined,
    query: {
      enabled: !!contracts.uiDataProvider.address && !!contracts.lendingPool.address,
      refetchInterval: 15000, // Refetch every 15 seconds
      staleTime: 10000,
    },
  });

  const markets: MarketData[] = data ? (data as readonly RawMarketData[]).map(toMarketData) : [];

  return {
    markets,
    isLoading,
    error,
    refetch,
    isConfigured: !!contracts.uiDataProvider.address && !!contracts.lendingPool.address,
  };
}

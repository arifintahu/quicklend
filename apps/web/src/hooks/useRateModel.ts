'use client';

import { useReadContract, useReadContracts } from 'wagmi';
import { formatUnits } from 'viem';
import { interestRateModelAbi } from '@quicklend/contracts';
import { contracts } from '@/lib/contracts';
import type { RateCurve } from '@/lib/calculations';

const PARAMS = ['BASE_RATE', 'SLOPE_1', 'SLOPE_2', 'OPTIMAL_UTILIZATION', 'RESERVE_FACTOR'] as const;

/** The market's interest rate curve, read from its InterestRateModel (immutable, so cached long). */
export function useRateModel(asset: `0x${string}` | undefined) {
    const { data: market, error: marketError } = useReadContract({
        address: contracts.lendingPool.address,
        abi: contracts.lendingPool.abi,
        functionName: 'markets',
        args: asset ? [asset] : undefined,
        query: { enabled: !!asset && !!contracts.lendingPool.address, staleTime: Infinity },
    });

    // markets(asset) returns (isListed, ltv, liqThreshold, liqBonus, interestRateModel, ...).
    const model = market ? (market as readonly unknown[])[4] as `0x${string}` : undefined;

    const { data, isLoading, error } = useReadContracts({
        contracts: PARAMS.map((functionName) => ({ address: model, abi: interestRateModelAbi, functionName })),
        query: { enabled: !!model, staleTime: Infinity },
    });

    const values = data?.map((r) => (r.status === 'success' ? Number(formatUnits(r.result as bigint, 18)) : undefined));
    const curve: (RateCurve & { reserveFactor: number }) | undefined =
        values && values.every((v) => v !== undefined)
            ? {
                  baseRate: values[0]!,
                  slope1: values[1]!,
                  slope2: values[2]!,
                  optimalUtilization: values[3]!,
                  reserveFactor: values[4]!,
              }
            : undefined;

    return { curve, isLoading: !!asset && (isLoading || (!model && !marketError)), error: marketError ?? error };
}

'use client';

import React from 'react';
import { Skeleton } from '@/components/atoms/Skeleton';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { HealthFactorData } from '@/lib/calculations';
import { cn, formatCurrency, formatPercentage } from '@/lib/utils';

interface AccountSummaryProps {
    health: HealthFactorData;
    isConnected: boolean;
    isLoading: boolean;
}

interface TileProps {
    label: string;
    value: string;
    note: string;
    tone?: string;
    isLoading: boolean;
    /** Phones: a half-width tile with a smaller figure. */
    small?: boolean;
}

const Tile: React.FC<TileProps> = ({ label, value, note, tone, isLoading, small }) => (
    <div className={cn('ledger-card min-w-0 flex-1', small ? 'px-3.5 py-3' : 'px-5 py-4')}>
        <div className="text-sm text-ink-muted">{label}</div>
        {isLoading ? (
            <Skeleton className="my-1 h-8 w-32 max-w-full bg-line" />
        ) : (
            <div className={cn('font-data font-medium tabular-nums', small ? 'text-[19px]' : 'text-[26px]', tone)}>{value}</div>
        )}
        <div className={cn('text-ink-muted', small ? 'text-xs' : 'text-[13px]')}>{note}</div>
    </div>
);

/** Net worth, remaining borrow room and net APY, beside the runway card. */
export const AccountSummary: React.FC<AccountSummaryProps> = ({ health, isConnected, isLoading }) => {
    const isMobile = useIsMobile();
    const empty = !isConnected;
    const canStillBorrow = Math.max(0, health.borrowLimitUSD - health.totalDebtUSD);

    if (isMobile) {
        // Same basis as netAPY: collateral minus debt.
        const perDay = ((health.totalCollateralUSD - health.totalDebtUSD) * health.netAPY) / 365;
        return (
            <section aria-label="Totals" className="flex flex-col gap-2.5">
                <Tile
                    label="Net worth"
                    value={empty ? '—' : formatCurrency(health.totalSuppliedUSD - health.totalDebtUSD)}
                    note={
                        empty
                            ? 'Supplied minus borrowed'
                            : `Supplied ${formatCurrency(health.totalSuppliedUSD)} − borrowed ${formatCurrency(health.totalDebtUSD)}`
                    }
                    isLoading={isLoading}
                />
                <div className="grid grid-cols-2 gap-2.5">
                    <Tile
                        small
                        label="Can still borrow"
                        value={empty ? '—' : formatCurrency(canStillBorrow)}
                        note="Within your limit"
                        isLoading={isLoading}
                    />
                    <Tile
                        small
                        label="Net APY"
                        value={empty ? '—' : formatPercentage(health.netAPY)}
                        note={empty ? 'Earned minus paid' : `≈ ${formatCurrency(perDay)} a day`}
                        tone={empty ? undefined : health.netAPY < 0 ? 'text-owe' : 'text-earn'}
                        isLoading={isLoading}
                    />
                </div>
            </section>
        );
    }

    return (
        <div className="flex min-w-0 flex-col gap-3">
            <Tile
                label="Net worth"
                value={empty ? '—' : formatCurrency(health.totalSuppliedUSD - health.totalDebtUSD)}
                note={
                    empty
                        ? 'Supplied minus borrowed'
                        : `Supplied ${formatCurrency(health.totalSuppliedUSD)} − borrowed ${formatCurrency(health.totalDebtUSD)}`
                }
                isLoading={isLoading}
            />
            <Tile
                label="You can still borrow"
                value={empty ? '—' : formatCurrency(canStillBorrow)}
                note="Within your borrow limit"
                isLoading={isLoading}
            />
            <Tile
                label="Net APY"
                value={empty ? '—' : formatPercentage(health.netAPY)}
                note="Interest earned minus interest paid"
                tone={empty ? undefined : health.netAPY < 0 ? 'text-owe' : 'text-earn'}
                isLoading={isLoading}
            />
        </div>
    );
};

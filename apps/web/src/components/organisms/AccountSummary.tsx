import React from 'react';
import { Skeleton } from '@/components/atoms/Skeleton';
import type { HealthFactorData } from '@/lib/calculations';
import { cn, formatCurrency, formatPercentage } from '@/lib/utils';

interface AccountSummaryProps {
    health: HealthFactorData;
    isConnected: boolean;
    isLoading: boolean;
}

const Tile: React.FC<{ label: string; value: string; note: string; tone?: string; isLoading: boolean }> = ({
    label,
    value,
    note,
    tone,
    isLoading,
}) => (
    <div className="ledger-card flex-1 px-5 py-4">
        <div className="text-sm text-ink-muted">{label}</div>
        {isLoading ? (
            <Skeleton className="my-1 h-8 w-32 bg-line" />
        ) : (
            <div className={cn('font-data text-[26px] font-medium tabular-nums', tone)}>{value}</div>
        )}
        <div className="text-[13px] text-ink-muted">{note}</div>
    </div>
);

/** Net worth, remaining borrow room and net APY, beside the runway card. */
export const AccountSummary: React.FC<AccountSummaryProps> = ({ health, isConnected, isLoading }) => {
    const empty = !isConnected;
    const canStillBorrow = Math.max(0, health.borrowLimitUSD - health.totalDebtUSD);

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

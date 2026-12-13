'use client';

import React from 'react';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import type { ActionType } from '@/components/organisms/ActionCard';
import type { ViewMode } from '@/contexts/SettingsContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { MarketData } from '@/hooks/useMarkets';
import type { UserPosition } from '@/hooks/useUserPositions';
import { formatAmount, formatCurrency, formatPercentage, formatUsdValue } from '@/lib/utils';

interface PositionsListProps {
    mode: ViewMode;
    positions: UserPosition[];
    markets: MarketData[];
    onAction: (asset: MarketData, action: ActionType) => void;
}

interface Row {
    position: UserPosition;
    market: MarketData;
}

const usdTotal = (rows: Row[], amount: (p: UserPosition) => number) =>
    rows.reduce((sum, { position, market }) => sum + amount(position) * market.price, 0);

/** The account's supplies and borrows: plain rows in Simple mode, tables in Pro. */
export const PositionsList: React.FC<PositionsListProps> = ({ mode, positions, markets, onAction }) => {
    const isMobile = useIsMobile();
    const withMarket = positions
        .map((position) => ({ position, market: markets.find((m) => m.symbol === position.symbol) }))
        .filter((r): r is Row => r.market !== undefined);
    const supplies = withMarket.filter((r) => r.position.suppliedAmount > 0);
    const borrows = withMarket.filter((r) => r.position.borrowedAmount > 0);

    if (supplies.length === 0 && borrows.length === 0) return null;

    if (isMobile) {
        // Phones: one short list; Portfolio has the full controls.
        const row = (key: string, market: MarketData, amount: number, detail: React.ReactNode, action: ActionType, label: string) => (
            <li key={key} aria-label={`${market.symbol} ${action === 'repay' ? 'borrowed' : 'supplied'}`} className="flex items-center gap-2.5 border-t border-line py-3">
                <TokenIcon symbol={market.symbol} size="sm" />
                <div className="min-w-0 flex-1">
                    <strong>{market.symbol}</strong>
                    <div className="text-[13px]">{detail}</div>
                </div>
                <div className="text-right font-data tabular-nums">
                    {formatAmount(amount)}
                    <div className="text-xs text-ink-muted">{formatUsdValue(amount, market)}</div>
                </div>
                <button type="button" className="btn-ledger shrink-0 px-3.5" onClick={() => onAction(market, action)}>
                    {label}
                </button>
            </li>
        );
        return (
            <section aria-labelledby="positions-title" className="ledger-card px-3.5 pb-0.5 pt-3.5">
                <h2 id="positions-title" className="mb-1.5 font-display text-[17px] font-semibold">
                    Your positions
                </h2>
                <ul>
                    {supplies.map(({ position, market }) =>
                        row(
                            `s-${market.symbol}`,
                            market,
                            position.suppliedAmount,
                            <>
                                <span className="text-earn">
                                    Earning <span className="font-data">{formatPercentage(market.supplyAPY)}</span>
                                </span>
                                {position.isCollateral && <span className="text-ink-muted"> · collateral</span>}
                            </>,
                            'withdraw',
                            'Withdraw'
                        )
                    )}
                    {borrows.map(({ position, market }) =>
                        row(
                            `b-${market.symbol}`,
                            market,
                            position.borrowedAmount,
                            <span className="text-owe">
                                Paying <span className="font-data">{formatPercentage(market.borrowAPY)}</span>
                            </span>,
                            'repay',
                            'Repay'
                        )
                    )}
                </ul>
            </section>
        );
    }

    if (mode === 'simple') {
        return (
            <section aria-labelledby="positions-title" className="flex flex-col gap-3">
                <h2 id="positions-title" className="font-display text-[22px] font-semibold">
                    Your positions
                </h2>
                {supplies.map(({ position, market }) => (
                    <div key={`s-${market.symbol}`} className="ledger-card flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                        <div className="flex min-w-[220px] flex-[1_1_240px] items-center gap-2.5">
                            <TokenIcon symbol={market.symbol} />
                            <strong>{market.symbol}</strong>
                            <span className="text-sm text-ink-muted">
                                · supplied{position.isCollateral ? ' · used as collateral' : ''}
                            </span>
                        </div>
                        <div className="flex-[0_1_200px] font-data tabular-nums">
                            {formatAmount(position.suppliedAmount)}{' '}
                            <span className="text-ink-muted">≈ {formatUsdValue(position.suppliedAmount, market)}</span>
                        </div>
                        <div className="flex-[0_1_150px] text-sm text-earn">
                            Earning <span className="font-data">{formatPercentage(market.supplyAPY)}</span>
                        </div>
                        <div className="flex gap-2">
                            <button type="button" className="btn-ledger" onClick={() => onAction(market, 'withdraw')}>
                                Withdraw
                            </button>
                            <button type="button" className="btn-ledger" onClick={() => onAction(market, 'supply')}>
                                Supply
                            </button>
                        </div>
                    </div>
                ))}
                {borrows.map(({ position, market }) => (
                    <div key={`b-${market.symbol}`} className="ledger-card flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                        <div className="flex min-w-[220px] flex-[1_1_240px] items-center gap-2.5">
                            <TokenIcon symbol={market.symbol} />
                            <strong>{market.symbol}</strong>
                            <span className="text-sm text-ink-muted">· borrowed</span>
                        </div>
                        <div className="flex-[0_1_200px] font-data tabular-nums">
                            {formatAmount(position.borrowedAmount)}{' '}
                            <span className="text-ink-muted">≈ {formatUsdValue(position.borrowedAmount, market)}</span>
                        </div>
                        <div className="flex-[0_1_150px] text-sm text-owe">
                            Paying <span className="font-data">{formatPercentage(market.borrowAPY)}</span>
                        </div>
                        <div className="flex gap-2">
                            <button type="button" className="btn-ledger btn-ledger-primary" onClick={() => onAction(market, 'repay')}>
                                Repay
                            </button>
                            <button type="button" className="btn-ledger" onClick={() => onAction(market, 'borrow')}>
                                Borrow
                            </button>
                        </div>
                    </div>
                ))}
            </section>
        );
    }

    return (
        <div className="flex flex-wrap gap-5">
            {supplies.length > 0 && (
                <section aria-labelledby="supplies-title" className="ledger-card min-w-0 flex-[1_1_520px]">
                    <h2 id="supplies-title" className="px-4 pb-1.5 pt-4 font-display text-lg font-semibold">
                        Your supplies{' '}
                        <span className="font-data text-sm font-normal text-ink-muted">
                            {formatCurrency(usdTotal(supplies, (p) => p.suppliedAmount))}
                        </span>
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="ledger-table min-w-[520px]">
                            <thead>
                                <tr>
                                    <th scope="col">Asset</th>
                                    <th scope="col">Balance</th>
                                    <th scope="col">APY</th>
                                    <th scope="col">Collateral</th>
                                    <th scope="col"><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {supplies.map(({ position, market }) => (
                                    <tr key={market.symbol}>
                                        <th scope="row" className="font-semibold">
                                            <span className="flex items-center gap-2.5">
                                                <TokenIcon symbol={market.symbol} size="sm" />
                                                {market.symbol}
                                            </span>
                                        </th>
                                        <td className="font-data tabular-nums">
                                            {formatAmount(position.suppliedAmount)}
                                            <div className="text-xs text-ink-muted">{formatUsdValue(position.suppliedAmount, market)}</div>
                                        </td>
                                        <td className="font-data text-earn">{formatPercentage(market.supplyAPY)}</td>
                                        <td>{position.isCollateral ? 'On' : 'Off'}</td>
                                        <td>
                                            <div className="flex justify-end gap-2">
                                                <button type="button" className="btn-ledger" onClick={() => onAction(market, 'withdraw')}>
                                                    Withdraw
                                                </button>
                                                <button type="button" className="btn-ledger" onClick={() => onAction(market, 'supply')}>
                                                    Supply
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
            {borrows.length > 0 && (
                <section aria-labelledby="borrows-title" className="ledger-card min-w-0 flex-[1_1_420px] self-start">
                    <h2 id="borrows-title" className="px-4 pb-1.5 pt-4 font-display text-lg font-semibold">
                        Your borrows{' '}
                        <span className="font-data text-sm font-normal text-ink-muted">
                            {formatCurrency(usdTotal(borrows, (p) => p.borrowedAmount))}
                        </span>
                    </h2>
                    <div className="overflow-x-auto">
                        <table className="ledger-table min-w-[420px]">
                            <thead>
                                <tr>
                                    <th scope="col">Asset</th>
                                    <th scope="col">Debt</th>
                                    <th scope="col">APY</th>
                                    <th scope="col"><span className="sr-only">Actions</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {borrows.map(({ position, market }) => (
                                    <tr key={market.symbol}>
                                        <th scope="row" className="font-semibold">
                                            <span className="flex items-center gap-2.5">
                                                <TokenIcon symbol={market.symbol} size="sm" />
                                                {market.symbol}
                                            </span>
                                        </th>
                                        <td className="font-data tabular-nums">
                                            {formatAmount(position.borrowedAmount)}
                                            <div className="text-xs text-ink-muted">{formatUsdValue(position.borrowedAmount, market)}</div>
                                        </td>
                                        <td className="font-data text-owe">{formatPercentage(market.borrowAPY)}</td>
                                        <td>
                                            <div className="flex justify-end gap-2">
                                                <button type="button" className="btn-ledger btn-ledger-primary" onClick={() => onAction(market, 'repay')}>
                                                    Repay
                                                </button>
                                                <button type="button" className="btn-ledger" onClick={() => onAction(market, 'borrow')}>
                                                    Borrow
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
};

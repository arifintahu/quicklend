"use client";

import React, { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Skeleton } from '@/components/atoms/Skeleton';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import { PageShell } from '@/components/organisms/PageShell';
import { useSettings } from '@/contexts/SettingsContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useMarkets } from '@/hooks/useMarkets';
import { useTransactionHistory } from '@/hooks/useTransactionHistory';
import { useWallet } from '@/hooks/useWallet';
import type { TransactionEvent } from '@/lib/api';
import { describeActivity, describeEvent, formatTokenAmount } from '@/lib/utils';
import { appChain } from '@/lib/wagmi';

const PAGE_SIZE = 20;

const shortHash = (hash: string) => (hash ? `${hash.slice(0, 6)}…${hash.slice(-4)}` : '');
const dayOf = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const ACTION_TONE: Record<string, string> = { Supply: 'text-earn', Repay: 'text-earn', Borrow: 'text-owe', Withdraw: 'text-ink', Liquidate: 'text-risk' };

export default function HistoryPage() {
    const [page, setPage] = useState(1);
    const { history, pagination, isLoading, error, refetch } = useTransactionHistory(page, PAGE_SIZE);
    const { markets } = useMarkets();
    const { isConnected, openConnectModal } = useWallet();
    const { settings } = useSettings();
    const isMobile = useIsMobile();
    const mode = settings.viewMode;

    // Local chains have no explorer: the hash is then shown without a link.
    const explorerUrl = appChain.blockExplorers?.default?.url;

    const resolve = (tx: TransactionEvent) => {
        const market = tx.asset ? markets.find((m) => m.asset.toLowerCase() === tx.asset.toLowerCase()) : undefined;
        return {
            symbol: market?.symbol ?? (tx.asset ? shortHash(tx.asset) : '—'),
            known: !!market,
            amount: formatTokenAmount(tx.amount, market?.decimals),
        };
    };

    const hashCell = (hash: string) =>
        explorerUrl ? (
            <a
                href={`${explorerUrl}/tx/${hash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 font-data text-sm text-earn hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                {isMobile ? `${hash.slice(0, 6)}…` : shortHash(hash)} <ExternalLink size={12} aria-hidden="true" />
                <span className="sr-only">(opens the block explorer)</span>
            </a>
        ) : (
            <span className="font-data text-sm text-ink-muted">{isMobile ? `${hash.slice(0, 6)}…` : shortHash(hash)}</span>
        );

    const exportCsv = () => {
        const header = 'time,action,asset,amount,block,tx_hash';
        const lines = history.map((tx) => {
            const { symbol, amount } = resolve(tx);
            return [tx.timestamp, describeEvent(tx.eventName), symbol, amount.replace(/,/g, ''), tx.blockNumber, tx.txHash].join(',');
        });
        const url = URL.createObjectURL(new Blob([[header, ...lines].join('\n')], { type: 'text/csv' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `quicklend-history-page-${page}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    let content: React.ReactNode;
    if (!isConnected) {
        content = (
            <section className="ledger-card flex flex-col items-start gap-4 p-7">
                <h2 className="font-display text-2xl font-semibold">Connect your wallet to see your history.</h2>
                <button type="button" className="btn-ledger btn-ledger-primary" onClick={openConnectModal}>
                    Connect wallet
                </button>
            </section>
        );
    } else if (isLoading) {
        content = (
            <div role="status" className="ledger-card flex flex-col gap-3 p-5">
                <span className="sr-only">Loading history</span>
                <Skeleton className="h-12 w-full bg-line" />
                <Skeleton className="h-12 w-full bg-line" />
                <Skeleton className="h-12 w-full bg-line" />
            </div>
        );
    } else if (error) {
        content = (
            <section role="alert" className="ledger-card flex flex-col items-start gap-3 p-7">
                <h2 className="font-display text-xl font-semibold">History could not be loaded.</h2>
                <p className="text-ink-muted">The history service did not answer. Your funds are unaffected; this page only reads past activity.</p>
                <button type="button" className="btn-ledger" onClick={() => refetch()}>
                    Try again
                </button>
            </section>
        );
    } else if (history.length === 0) {
        content = (
            <section className="ledger-card flex flex-col items-start gap-2 p-7">
                <h2 className="font-display text-xl font-semibold">No transactions yet</h2>
                <p className="text-ink-muted">Your transaction history will appear here once you supply or borrow.</p>
            </section>
        );
    } else if (mode === 'simple') {
        const days: { day: string; items: TransactionEvent[] }[] = [];
        for (const tx of history) {
            const day = dayOf(tx.timestamp);
            const last = days[days.length - 1];
            if (last?.day === day) last.items.push(tx);
            else days.push({ day, items: [tx] });
        }
        content = (
            <section aria-label="Activity" className="flex flex-col gap-4">
                {days.map(({ day, items }) => (
                    <div key={day} className="ledger-card px-3.5 pb-0.5 pt-3 md:px-5 md:pb-1 md:pt-4">
                        <h2 className="mb-1 font-display text-sm font-semibold text-ink-muted">{day}</h2>
                        <ul>
                            {items.map((tx, i) => {
                                const { symbol, known, amount } = resolve(tx);
                                return (
                                    <li key={`${tx.txHash}-${i}`} className="flex items-center gap-x-3 gap-y-1 border-t border-line py-3 md:flex-wrap md:gap-x-5">
                                        {known ? <TokenIcon symbol={symbol} size="sm" /> : <span className="w-6" aria-hidden="true" />}
                                        <div className="min-w-0 flex-1 md:flex-[1_1_240px]">
                                            <strong className="font-semibold">
                                                {known
                                                    ? describeActivity(tx.eventName, amount, symbol)
                                                    : `${describeEvent(tx.eventName)} · unlisted token ${symbol}`}
                                            </strong>
                                            <div className="text-[13px] text-ink-muted">
                                                <span className="font-data">{timeOf(tx.timestamp)}</span> · Confirmed
                                            </div>
                                        </div>
                                        {hashCell(tx.txHash)}
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                ))}
            </section>
        );
    } else if (isMobile) {
        content = (
            <section aria-label="Activity" className="ledger-card px-3.5">
                <ul>
                    {history.map((tx, i) => {
                        const { symbol, known, amount } = resolve(tx);
                        return (
                            <li
                                key={`${tx.txHash}-${i}`}
                                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 border-b border-line py-3 last:border-b-0"
                            >
                                <span className="font-semibold">
                                    <span className={ACTION_TONE[tx.eventName] ?? 'text-ink'}>{describeEvent(tx.eventName)}</span>{' '}
                                    <span className={known ? undefined : 'font-data text-sm text-ink-muted'}>{symbol}</span>
                                </span>
                                <span className="text-right font-data">{amount}</span>
                                <span className="text-xs text-ink-muted">
                                    <span className="font-data">
                                        {dayOf(tx.timestamp)} · {timeOf(tx.timestamp)}
                                    </span>{' '}
                                    · block <span className="font-data">{Number(tx.blockNumber).toLocaleString('en-US')}</span>
                                </span>
                                <span className="text-right">{hashCell(tx.txHash)}</span>
                            </li>
                        );
                    })}
                </ul>
            </section>
        );
    } else {
        content = (
            <section aria-label="Activity" className="ledger-card">
                <div className="overflow-x-auto">
                    <table className="ledger-table min-w-[860px]">
                        <thead>
                            <tr>
                                <th scope="col">Action</th>
                                <th scope="col">Asset</th>
                                <th scope="col">Amount</th>
                                <th scope="col">Time</th>
                                <th scope="col">Block</th>
                                <th scope="col">Tx hash</th>
                            </tr>
                        </thead>
                        <tbody>
                            {history.map((tx, i) => {
                                const { symbol, known, amount } = resolve(tx);
                                return (
                                    <tr key={`${tx.txHash}-${i}`}>
                                        <th scope="row" className={`font-semibold ${ACTION_TONE[tx.eventName] ?? 'text-ink'}`}>
                                            {describeEvent(tx.eventName)}
                                        </th>
                                        <td>
                                            <span className="flex items-center gap-2.5">
                                                {known && <TokenIcon symbol={symbol} size="sm" />}
                                                <span className={known ? 'font-semibold' : 'font-data text-ink-muted'}>{symbol}</span>
                                            </span>
                                        </td>
                                        <td className="font-data tabular-nums">
                                            {amount}
                                            {!known && tx.amount && <span className="text-xs text-ink-muted"> (raw units)</span>}
                                        </td>
                                        <td className="font-data">
                                            {dayOf(tx.timestamp)} · {timeOf(tx.timestamp)}
                                        </td>
                                        <td className="font-data">{Number(tx.blockNumber).toLocaleString('en-US')}</td>
                                        <td>{hashCell(tx.txHash)}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        );
    }

    const showPager = isConnected && !isLoading && !error && (page > 1 || history.length > 0);

    return (
        <PageShell
            title="History"
            description="Your confirmed transactions on QuickLend, newest first."
            shortDescription="Confirmed transactions, newest first."
            actions={
                mode === 'pro' && history.length > 0 ? (
                    <button type="button" className="btn-ledger" onClick={exportCsv}>
                        Export this page (CSV)
                    </button>
                ) : undefined
            }
        >
            {content}
            {showPager && (
                <nav aria-label="History pages" className="flex items-center justify-between gap-3">
                    <button type="button" className="btn-ledger" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                        Previous
                    </button>
                    <span className="text-sm text-ink-muted">Page {pagination.page}</span>
                    <button
                        type="button"
                        className="btn-ledger"
                        onClick={() => setPage((p) => p + 1)}
                        disabled={history.length < pagination.limit}
                    >
                        Next
                    </button>
                </nav>
            )}
        </PageShell>
    );
}

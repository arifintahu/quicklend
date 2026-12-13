"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Skeleton } from '@/components/atoms/Skeleton';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import { PriceFeedWarning } from '@/components/molecules/PriceFeedWarning';
import type { ActionType } from '@/components/organisms/ActionCard';
import { ActionCardHost } from '@/components/organisms/ActionCardHost';
import { CollateralDialog } from '@/components/organisms/CollateralDialog';
import { PageShell } from '@/components/organisms/PageShell';
import { useSettings } from '@/contexts/SettingsContext';
import { useActionModal } from '@/hooks/useActionModal';
import { useLendingActions } from '@/hooks/useLendingActions';
import { useMarkets, type MarketData } from '@/hooks/useMarkets';
import { useUserPositions, type UserPosition } from '@/hooks/useUserPositions';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useWallet } from '@/hooks/useWallet';
import { collateralRunway, collateralToggleImpact, healthZone } from '@/lib/calculations';
import { cn, formatAmount, formatCurrency, formatPercentage, formatUsdValue } from '@/lib/utils';

interface Row {
    position: UserPosition;
    market: MarketData;
}

const Tile: React.FC<{ label: string; value: string; note: string; tone?: string; isLoading: boolean }> = ({
    label,
    value,
    note,
    tone,
    isLoading,
}) => (
    <div className="ledger-card min-w-0 px-3.5 py-3 md:flex-[1_1_220px] md:px-5 md:py-4">
        <div className="text-sm text-ink-muted">{label}</div>
        {isLoading ? (
            <Skeleton className="my-1 h-8 w-32 bg-line" />
        ) : (
            <div className={cn('font-data text-[19px] font-medium tabular-nums md:text-[26px]', tone)}>{value}</div>
        )}
        <div className="text-xs text-ink-muted md:text-[13px]">{note}</div>
    </div>
);

const CollateralSwitch: React.FC<{ row: Row; disabled: boolean; onToggle: (row: Row) => void }> = ({ row, disabled, onToggle }) => (
    <button
        type="button"
        role="switch"
        aria-checked={row.position.isCollateral}
        aria-label={`Use ${row.market.symbol} as collateral`}
        disabled={disabled}
        onClick={() => onToggle(row)}
        className="inline-flex h-11 w-[52px] shrink-0 cursor-pointer items-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
    >
        <span
            aria-hidden="true"
            className={cn(
                'flex h-6 w-11 items-center rounded-full p-[3px] transition-colors',
                row.position.isCollateral ? 'justify-end bg-ink' : 'justify-start bg-line-strong'
            )}
        >
            <span className="h-[18px] w-[18px] rounded-full bg-white" />
        </span>
    </button>
);

const Stat: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div>
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="font-data text-lg">{children}</dd>
    </div>
);

export default function PortfolioPage() {
    const { markets, isLoading: marketsLoading } = useMarkets();
    const { positions: userPositions, isConnected, isLoading: positionsLoading } = useUserPositions();
    const { openConnectModal } = useWallet();
    const { setCollateral, isPending } = useLendingActions();
    const { settings } = useSettings();
    const mode = settings.viewMode;
    const modal = useActionModal(markets, userPositions);
    const health = modal.healthData;
    const [turningOff, setTurningOff] = useState<Row | null>(null);
    const isMobile = useIsMobile();

    const isLoading = marketsLoading || (isConnected && positionsLoading);
    const rows = userPositions
        .map((position) => ({ position, market: markets.find((m) => m.symbol === position.symbol) }))
        .filter((r): r is Row => r.market !== undefined);
    const supplies = rows.filter((r) => r.position.suppliedAmount > 0);
    const borrows = rows.filter((r) => r.position.borrowedAmount > 0);
    const hasDebt = borrows.length > 0;

    const equity = health.totalCollateralUSD - health.totalDebtUSD;
    const perDay = (equity * health.netAPY) / 365;
    const limitUsed = health.borrowLimitUSD > 0 ? Math.min(1, health.totalDebtUSD / health.borrowLimitUSD) : 0;
    const left = Math.max(0, health.borrowLimitUSD - health.totalDebtUSD);
    const zone = healthZone(health.healthFactor);
    const ltv = health.totalCollateralUSD > 0 ? health.totalDebtUSD / health.totalCollateralUSD : 0;
    const maxLtv = health.totalCollateralUSD > 0 ? health.borrowLimitUSD / health.totalCollateralUSD : 0;

    const openAction = (asset: MarketData, action: ActionType) => modal.setSelectedAsset({ asset, action });

    const toggleCollateral = (row: Row) => {
        if (row.position.isCollateral) setTurningOff(row);
        else setCollateral(row.market.asset, true);
    };

    const overlays = (
        <>
            <ActionCardHost modal={modal} />
            {turningOff && (
                <CollateralDialog
                    symbol={turningOff.market.symbol}
                    currentHealthFactor={health.healthFactor}
                    impact={collateralToggleImpact(markets, userPositions, turningOff.market.symbol)}
                    onCancel={() => setTurningOff(null)}
                    onConfirm={() => {
                        setCollateral(turningOff.market.asset, false);
                        setTurningOff(null);
                    }}
                />
            )}
        </>
    );

    if (!isConnected) {
        return (
            <PageShell title="Portfolio" description="Everything you have supplied and borrowed on QuickLend, read live from the chain."
            shortDescription="Your supplies and loans, live.">
                <section className="ledger-card flex flex-col items-start gap-4 p-7">
                    <h2 className="font-display text-2xl font-semibold">Connect your wallet to see your portfolio.</h2>
                    <p className="text-ink-muted">Your supplies, loans and collateral settings appear here once a wallet is connected.</p>
                    <button type="button" className="btn-ledger btn-ledger-primary" onClick={openConnectModal}>
                        Connect wallet
                    </button>
                </section>
            </PageShell>
        );
    }

    return (
        <PageShell
            title="Portfolio"
            description="Everything you have supplied and borrowed on QuickLend, read live from the chain."
            shortDescription="Your supplies and loans, live."
            overlays={overlays}
        >
            <PriceFeedWarning markets={markets} />

            <section aria-label="Summary" className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:gap-5 [&>*:first-child]:col-span-2">
                <Tile
                    label="Net worth"
                    value={formatCurrency(health.totalSuppliedUSD - health.totalDebtUSD)}
                    note={`Supplied ${formatCurrency(health.totalSuppliedUSD)} − borrowed ${formatCurrency(health.totalDebtUSD)}`}
                    isLoading={isLoading}
                />
                <Tile
                    label="Net APY"
                    value={formatPercentage(health.netAPY)}
                    note={`About ${formatCurrency(perDay)} a day at today's rates`}
                    tone={health.netAPY < 0 ? 'text-owe' : 'text-earn'}
                    isLoading={isLoading}
                />
                <Tile
                    label="Safety runway"
                    value={hasDebt ? `${Math.floor(collateralRunway(health.healthFactor) * 100)}%` : 'No debt'}
                    note={
                        hasDebt
                            ? `Collateral value it can lose · health factor ${health.healthFactor.toFixed(2)}`
                            : 'Nothing can be liquidated'
                    }
                    tone={hasDebt ? { safe: 'text-earn', caution: 'text-owe', liquidation: 'text-risk' }[zone] : 'text-earn'}
                    isLoading={isLoading}
                />
            </section>

            {health.borrowLimitUSD > 0 && (
                <section aria-labelledby="limit-title" className="ledger-card flex flex-col gap-3 px-5 py-5">
                    <h2 id="limit-title" className="font-display text-sm font-semibold uppercase tracking-wide text-ink-muted">
                        Borrow limit
                    </h2>
                    <div
                        role="meter"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(limitUsed * 100)}
                        aria-label={`Borrow limit used: ${formatPercentage(limitUsed)}`}
                        className="h-3.5 rounded-full bg-line"
                    >
                        <div className="h-3.5 rounded-full bg-zone-caution" style={{ width: `${limitUsed * 100}%` }} />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-sm text-ink-muted">
                        <span>
                            Borrowed <span className="font-data text-ink">{formatCurrency(health.totalDebtUSD)}</span> (
                            <span className="font-data">{formatPercentage(limitUsed)}</span>)
                        </span>
                        <span>
                            Limit <span className="font-data text-ink">{formatCurrency(health.borrowLimitUSD)}</span> ·{' '}
                            <span className="font-data text-ink">{formatCurrency(left)}</span> left
                        </span>
                    </div>
                </section>
            )}

            {!isLoading && rows.length === 0 && (
                <section className="ledger-card flex flex-col items-start gap-3 p-7">
                    <h2 className="font-display text-xl font-semibold">No positions yet.</h2>
                    <p className="text-ink-muted">Supply an asset to start earning; borrowing becomes possible once you have collateral.</p>
                    <Link href="/markets" className="btn-ledger btn-ledger-primary">
                        Browse markets
                    </Link>
                </section>
            )}

            {isMobile && supplies.length > 0 && (
                <section aria-labelledby="supplied-title" className="ledger-card px-3.5 pt-3.5">
                    <h2 id="supplied-title" className="font-display text-[17px] font-semibold">
                        Supplied{' '}
                        <span className="font-data text-[13px] font-normal text-ink-muted">{formatCurrency(health.totalSuppliedUSD)}</span>
                    </h2>
                    <ul>
                        {supplies.map((row) => {
                            const { position: p, market: m } = row;
                            return (
                                <li key={m.symbol} aria-label={m.symbol} className="flex flex-col gap-2.5 border-b border-line py-3.5 last:border-b-0">
                                    <div className="flex items-center gap-2.5">
                                        <TokenIcon symbol={m.symbol} size="sm" />
                                        <div className="min-w-0">
                                            <strong>{m.symbol}</strong>
                                            <div className="text-[13px] text-earn">
                                                Earning <span className="font-data">{formatPercentage(m.supplyAPY)}</span>
                                            </div>
                                        </div>
                                        <div className="ml-auto text-right font-data">
                                            {formatAmount(p.suppliedAmount)}
                                            <div className="text-xs text-ink-muted">{formatUsdValue(p.suppliedAmount, m)}</div>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-sm">Use as collateral</span>
                                        <CollateralSwitch row={row} disabled={isPending} onToggle={toggleCollateral} />
                                    </div>
                                    <div className="flex gap-2 [&>*]:flex-1">
                                        <button type="button" className="btn-ledger" onClick={() => openAction(m, 'withdraw')}>
                                            Withdraw
                                        </button>
                                        <button type="button" className="btn-ledger" onClick={() => openAction(m, 'supply')}>
                                            Supply
                                        </button>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}

            {isMobile && borrows.length > 0 && (
                <section aria-labelledby="borrowed-title" className="ledger-card px-3.5 pt-3.5">
                    <h2 id="borrowed-title" className="font-display text-[17px] font-semibold">
                        Borrowed{' '}
                        <span className="font-data text-[13px] font-normal text-ink-muted">{formatCurrency(health.totalDebtUSD)}</span>
                    </h2>
                    <ul>
                        {borrows.map(({ position: p, market: m }) => (
                            <li key={m.symbol} aria-label={m.symbol} className="flex flex-col gap-2.5 border-b border-line py-3.5 last:border-b-0">
                                <div className="flex items-center gap-2.5">
                                    <TokenIcon symbol={m.symbol} size="sm" />
                                    <div className="min-w-0">
                                        <strong>{m.symbol}</strong>
                                        <div className="text-[13px] text-owe">
                                            Paying <span className="font-data">{formatPercentage(m.borrowAPY)}</span>
                                        </div>
                                    </div>
                                    <div className="ml-auto text-right font-data">
                                        {formatAmount(p.borrowedAmount)}
                                        <div className="text-xs text-ink-muted">{formatUsdValue(p.borrowedAmount, m)}</div>
                                    </div>
                                </div>
                                <div className="flex gap-2 [&>*]:flex-1">
                                    <button type="button" className="btn-ledger btn-ledger-primary" onClick={() => openAction(m, 'repay')}>
                                        Repay
                                    </button>
                                    <button type="button" className="btn-ledger" onClick={() => openAction(m, 'borrow')}>
                                        Borrow
                                    </button>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {!isMobile && (
                <div className="flex flex-wrap gap-5">
                    {supplies.length > 0 && (
                        <section aria-labelledby="supplied-title" className="ledger-card min-w-0 flex-[1_1_560px]">
                            <h2 id="supplied-title" className="px-4 pb-1.5 pt-4 font-display text-lg font-semibold">
                                Supplied{' '}
                                <span className="font-data text-sm font-normal text-ink-muted">{formatCurrency(health.totalSuppliedUSD)}</span>
                            </h2>
                            <div className="overflow-x-auto">
                                <table className="ledger-table min-w-[560px]">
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
                                        {supplies.map((row) => {
                                            const { position: p, market: m } = row;
                                            return (
                                                <tr key={m.symbol}>
                                                    <th scope="row" className="font-semibold">
                                                        <span className="flex items-center gap-2.5">
                                                            <TokenIcon symbol={m.symbol} size="sm" />
                                                            {m.symbol}
                                                        </span>
                                                    </th>
                                                    <td className="font-data tabular-nums">
                                                        {formatAmount(p.suppliedAmount)}
                                                        <div className="text-xs text-ink-muted">{formatUsdValue(p.suppliedAmount, m)}</div>
                                                    </td>
                                                    <td className="font-data text-earn">{formatPercentage(m.supplyAPY)}</td>
                                                    <td>
                                                        <CollateralSwitch row={row} disabled={isPending} onToggle={toggleCollateral} />
                                                    </td>
                                                    <td>
                                                        <div className="flex justify-end gap-2">
                                                            <button type="button" className="btn-ledger" onClick={() => openAction(m, 'withdraw')}>
                                                                Withdraw
                                                            </button>
                                                            <button type="button" className="btn-ledger" onClick={() => openAction(m, 'supply')}>
                                                                Supply
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                            <p className="border-t border-line px-4 py-3 text-[13px] text-ink-muted">
                                Collateral backs your loans. Turning it off shortens your safety runway; you see the new figure before
                                you confirm.
                            </p>
                        </section>
                    )}

                    {borrows.length > 0 && (
                        <section aria-labelledby="borrowed-title" className="ledger-card min-w-0 flex-[1_1_440px] self-start">
                            <h2 id="borrowed-title" className="px-4 pb-1.5 pt-4 font-display text-lg font-semibold">
                                Borrowed{' '}
                                <span className="font-data text-sm font-normal text-ink-muted">{formatCurrency(health.totalDebtUSD)}</span>
                            </h2>
                            <div className="overflow-x-auto">
                                <table className="ledger-table min-w-[440px]">
                                    <thead>
                                        <tr>
                                            <th scope="col">Asset</th>
                                            <th scope="col">Debt</th>
                                            <th scope="col">APY</th>
                                            <th scope="col"><span className="sr-only">Actions</span></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {borrows.map(({ position: p, market: m }) => (
                                            <tr key={m.symbol}>
                                                <th scope="row" className="font-semibold">
                                                    <span className="flex items-center gap-2.5">
                                                        <TokenIcon symbol={m.symbol} size="sm" />
                                                        {m.symbol}
                                                    </span>
                                                </th>
                                                <td className="font-data tabular-nums">
                                                    {formatAmount(p.borrowedAmount)}
                                                    <div className="text-xs text-ink-muted">{formatUsdValue(p.borrowedAmount, m)}</div>
                                                </td>
                                                <td className="font-data text-owe">{formatPercentage(m.borrowAPY)}</td>
                                                <td>
                                                    <div className="flex justify-end gap-2">
                                                        <button type="button" className="btn-ledger btn-ledger-primary" onClick={() => openAction(m, 'repay')}>
                                                            Repay
                                                        </button>
                                                        <button type="button" className="btn-ledger" onClick={() => openAction(m, 'borrow')}>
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
            )}

            {mode === 'pro' && rows.length > 0 && (
                <section aria-labelledby="risk-title" className="ledger-card flex flex-col gap-4 p-4 md:p-6">
                    <h2 id="risk-title" className="font-display text-lg font-semibold">
                        Risk details
                    </h2>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-[repeat(auto-fit,minmax(220px,1fr))] md:gap-x-6 md:gap-y-4">
                        <Stat label="Health factor">{hasDebt ? health.healthFactor.toFixed(2) : '—'}</Stat>
                        <Stat label="Current LTV / max LTV">
                            {formatPercentage(ltv)} / {formatPercentage(maxLtv)}
                        </Stat>
                        <Stat label={health.liquidationAsset ? `${health.liquidationAsset} liquidation price, other prices fixed` : 'Liquidation price'}>
                            {health.liquidationPrice !== undefined ? formatCurrency(health.liquidationPrice) : '—'}
                        </Stat>
                        <Stat label="Rewards">
                            <span className="font-sans text-[15px]">QuickLend points, launching soon</span>
                        </Stat>
                    </dl>
                </section>
            )}
        </PageShell>
    );
}

'use client';

import React, { useState } from 'react';
import { AlertTriangle, Check } from 'lucide-react';
import { RunwayGauge } from '@/components/molecules/RunwayGauge';
import type { ViewMode } from '@/contexts/SettingsContext';
import {
    collateralRunway,
    healthFactorAfterDrop,
    healthZone,
    type HealthFactorData,
    type HealthZone,
} from '@/lib/calculations';
import { cn, formatCurrency, formatPercentage } from '@/lib/utils';

/** Largest fall in collateral value the what-if slider tests, in percent. */
const MAX_DROP = 70;

const ZONE_LABEL: Record<HealthZone, string> = { safe: 'Safe', caution: 'Caution', liquidation: 'Liquidation risk' };
const ZONE_CHIP: Record<HealthZone, string> = {
    safe: 'bg-earn-soft text-earn',
    caution: 'bg-owe-soft text-owe',
    liquidation: 'bg-risk-soft text-risk',
};
const ZONE_TEXT: Record<HealthZone, string> = { safe: 'text-earn', caution: 'text-owe', liquidation: 'text-risk' };

/** Whole percent, rounded down so the runway is never overstated. */
const floorPercent = (share: number) => `${Math.floor(share * 100)}%`;

export interface RunwayCollateral {
    symbol: string;
    price: number;
    priceAvailable: boolean;
}

interface RunwayCardProps {
    mode: ViewMode;
    isLoading: boolean;
    isConnected: boolean;
    hasSupply: boolean;
    hasDebt: boolean;
    healthFactor: number;
    health: HealthFactorData;
    collateral: RunwayCollateral[];
    onConnect?: () => void;
    onSupplyFirst?: () => void;
}

const ZoneChip: React.FC<{ zone: HealthZone; label?: string }> = ({ zone, label }) => (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold', ZONE_CHIP[zone])}>
        {zone === 'safe' ? <Check size={14} aria-hidden="true" /> : <AlertTriangle size={14} aria-hidden="true" />}
        {label ?? ZONE_LABEL[zone]}
    </span>
);

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div>
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="font-data text-lg">{value}</dd>
    </div>
);

/**
 * The dashboard's main card: how far the account is from liquidation, as a sentence and a gauge,
 * with a what-if slider. The sentence assumes the debt keeps its value while the collateral falls.
 */
export const RunwayCard: React.FC<RunwayCardProps> = ({
    mode,
    isLoading,
    isConnected,
    hasSupply,
    hasDebt,
    healthFactor,
    health,
    collateral,
    onConnect,
    onSupplyFirst,
}) => {
    const [drop, setDrop] = useState(0);

    const zone = healthZone(healthFactor);
    const projected = healthFactorAfterDrop(healthFactor, drop / 100);
    const projectedZone = healthZone(projected);
    const ltv = health.totalCollateralUSD > 0 ? health.totalDebtUSD / health.totalCollateralUSD : 0;
    const maxLtv = health.totalCollateralUSD > 0 ? health.borrowLimitUSD / health.totalCollateralUSD : 0;

    const header = (chip: React.ReactNode) => (
        <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
                id="runway-title"
                className="font-display text-sm font-semibold uppercase tracking-wide text-ink-muted"
            >
                Safety runway
            </h2>
            {chip}
        </div>
    );

    let body: React.ReactNode;
    if (isLoading) {
        body = (
            <>
                {header(null)}
                <p role="status" className="font-display text-2xl font-semibold">
                    Reading your position from the chain…
                </p>
                <RunwayGauge variant="loading" description="Loading your health factor" />
            </>
        );
    } else if (!isConnected) {
        body = (
            <>
                {header(null)}
                <p className="font-display text-2xl font-semibold md:text-[28px]">
                    Connect your wallet to see how far you are from liquidation.
                </p>
                <RunwayGauge variant="empty" description="No position: connect a wallet to see your health factor" />
                <div>
                    <button type="button" className="btn-ledger btn-ledger-primary" onClick={onConnect}>
                        Connect wallet
                    </button>
                </div>
            </>
        );
    } else if (!hasSupply) {
        body = (
            <>
                {header(null)}
                <p className="font-display text-2xl font-semibold md:text-[28px]">
                    No positions yet. Your runway starts with a first supply.
                </p>
                <RunwayGauge variant="empty" description="No position yet" />
                <p className="text-[15px] text-ink-muted">Until you borrow, nothing can be liquidated.</p>
                {onSupplyFirst && (
                    <div>
                        <button type="button" className="btn-ledger btn-ledger-primary" onClick={onSupplyFirst}>
                            Supply an asset
                        </button>
                    </div>
                )}
            </>
        );
    } else if (!hasDebt) {
        body = (
            <>
                {header(<ZoneChip zone="safe" label="No debt" />)}
                <p className="font-display text-2xl font-semibold md:text-[28px]">
                    You have no loan, so nothing can be liquidated.
                </p>
                <RunwayGauge healthFactor={Infinity} markerLabel="No debt" description="No debt: nothing can be liquidated" />
                <p className="text-[15px] text-ink-muted">
                    {health.borrowLimitUSD > 0
                        ? `You can borrow up to ${formatCurrency(health.borrowLimitUSD)} against your collateral.`
                        : 'Use a supplied asset as collateral to borrow against it.'}
                </p>
            </>
        );
    } else {
        const runway = collateralRunway(healthFactor);
        const hf = healthFactor.toFixed(2);
        const visible = collateral.filter((c) => c.priceAvailable);
        body = (
            <>
                {header(<ZoneChip zone={zone} />)}
                <p className="max-w-[22em] font-display text-2xl font-semibold leading-tight md:text-[34px]">
                    {zone === 'liquidation' ? (
                        'Your position can be liquidated now. Repay debt or add collateral.'
                    ) : (
                        <>
                            Your collateral can lose{' '}
                            <span className={cn('font-data', ZONE_TEXT[zone])}>{floorPercent(runway)}</span> of its value
                            before liquidation.
                        </>
                    )}
                </p>
                <RunwayGauge
                    healthFactor={healthFactor}
                    markerLabel={`You · ${hf}`}
                    projectedHealthFactor={drop > 0 ? projected : undefined}
                    description={`Health factor ${hf}, ${ZONE_LABEL[zone].toLowerCase()}. Liquidation happens below 1.0.`}
                />

                <div className="flex flex-col gap-1.5 border-t border-line pt-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <label htmlFor="what-if" className="text-[15px] font-semibold">
                            What if your collateral loses value?
                        </label>
                        <span aria-live="polite" className="text-sm text-ink-muted">
                            Collateral <span className="font-data text-ink">−{drop}%</span> → health factor{' '}
                            <span className={cn('font-data', ZONE_TEXT[projectedZone])}>{projected.toFixed(2)}</span> ·{' '}
                            <strong className={ZONE_TEXT[projectedZone]}>{ZONE_LABEL[projectedZone]}</strong>
                        </span>
                    </div>
                    <input
                        id="what-if"
                        type="range"
                        min={0}
                        max={MAX_DROP}
                        step={1}
                        value={drop}
                        onChange={(e) => setDrop(Number(e.target.value))}
                        aria-valuetext={`Collateral down ${drop}%, health factor ${projected.toFixed(2)}`}
                        className="h-11 w-full cursor-pointer accent-ink"
                    />
                    <p className="text-[13px] text-ink-muted">
                        Drag to test a fall in your collateral&apos;s value with the debt unchanged
                        {drop > 0 && visible.length > 0
                            ? `: ${visible.map((c) => `${c.symbol} at ${formatCurrency(c.price * (1 - drop / 100))}`).join(', ')}`
                            : ''}
                        . The dotted line shows where you would land. Nothing is sent on-chain.
                    </p>
                </div>

                {mode === 'simple' && (
                    <p className="max-w-[62ch] text-[15px] text-ink-muted">
                        Health factor compares your collateral, weighted by each asset&apos;s liquidation threshold,
                        with what you owe. Above 1.5 is comfortable. Below 1.0, part of your collateral can be sold
                        to repay the loan.
                    </p>
                )}
            </>
        );
    }

    return (
        <section aria-labelledby="runway-title" className="ledger-card flex min-w-0 flex-col gap-4 p-[18px] md:gap-5 md:p-7">
            {body}
            {mode === 'pro' && isConnected && hasSupply && !isLoading && (
                <dl className="grid grid-cols-2 gap-4 border-t border-line pt-4 md:grid-cols-4">
                    <Stat label="Health factor" value={hasDebt ? healthFactor.toFixed(2) : '—'} />
                    <Stat label="Current LTV / max" value={`${formatPercentage(ltv)} / ${formatPercentage(maxLtv)}`} />
                    <Stat label="Borrow limit used" value={formatPercentage(health.borrowPowerUsed)} />
                    <Stat
                        label={health.liquidationAsset ? `${health.liquidationAsset} liquidation price` : 'Liquidation price'}
                        value={health.liquidationPrice !== undefined ? formatCurrency(health.liquidationPrice) : '—'}
                    />
                </dl>
            )}
        </section>
    );
};

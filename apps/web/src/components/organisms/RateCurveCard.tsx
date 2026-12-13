'use client';

import React from 'react';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import { Skeleton } from '@/components/atoms/Skeleton';
import type { MarketData } from '@/hooks/useMarkets';
import { useRateModel } from '@/hooks/useRateModel';
import { aprToApy, borrowRateAt, utilization } from '@/lib/calculations';
import { cn, formatAmount, formatPercentage } from '@/lib/utils';

const W = 440;
const H = 200;
const X0 = 36;
const X1 = 430;
const Y0 = 170;
const Y1 = 24;

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
    <div className="flex justify-between gap-4">
        <dt className="text-ink-muted">{label}</dt>
        <dd className="text-right font-data">{value}</dd>
    </div>
);

const cap = (value: number | null, used: number, symbol: string) =>
    value === null ? 'No cap' : `${formatAmount(used)} / ${formatAmount(value)} ${symbol}`;

interface RateCurveCardProps {
    market: MarketData;
    /** Markets to pick from inside the card (phones, where the table's Curve buttons are absent). */
    choices?: MarketData[];
    onChoose?: (market: MarketData) => void;
}

/** Borrow APY across utilization for one market, with its current point and parameters. */
export const RateCurveCard: React.FC<RateCurveCardProps> = ({ market, choices, onChoose }) => {
    const { curve, isLoading, error } = useRateModel(market.asset);
    const now = utilization(market);

    let chart: React.ReactNode;
    if (curve) {
        const apy = (u: number) => aprToApy(borrowRateAt(u, curve));
        const top = apy(1) || 1;
        const x = (u: number) => X0 + u * (X1 - X0);
        const y = (r: number) => Y0 - (r / top) * (Y0 - Y1);
        const points = Array.from({ length: 101 }, (_, i) => `${x(i / 100).toFixed(1)},${y(apy(i / 100)).toFixed(1)}`).join(' ');
        const nowX = x(Math.min(1, now));
        const nowY = y(apy(now));
        const kinkX = x(curve.optimalUtilization);

        chart = (
            <svg
                role="img"
                aria-label={`Borrow APY for ${market.symbol} against utilization. It rises slowly to ${formatPercentage(apy(curve.optimalUtilization))} at the ${formatPercentage(curve.optimalUtilization)} kink, then steeply to ${formatPercentage(apy(1))} at 100%. Now ${formatPercentage(now)} used, ${formatPercentage(market.borrowAPY)} APY.`}
                viewBox={`0 0 ${W} ${H}`}
                className="h-auto w-full max-w-[640px]"
            >
                <line x1={X0} y1={Y0} x2={X1} y2={Y0} stroke="#B4BEB2" />
                <line x1={X0} y1={Y1 - 4} x2={X0} y2={Y0} stroke="#B4BEB2" />
                <line x1={kinkX} y1={Y1 - 4} x2={kinkX} y2={Y0} stroke="#B4BEB2" strokeDasharray="4 4" />
                <polyline points={points} fill="none" stroke="#C26A00" strokeWidth="2.5" strokeLinejoin="round" />
                <line x1={nowX} y1={Y1 - 4} x2={nowX} y2={Y0} stroke="#101814" strokeWidth="1.5" />
                <circle cx={nowX} cy={nowY} r="5" fill="#101814" />
                <text x={nowX > W / 2 ? nowX - 6 : nowX + 6} y={Y1 + 6} textAnchor={nowX > W / 2 ? 'end' : 'start'} fill="#101814" fontSize="12" className="font-data">
                    Now {formatPercentage(now)} · {formatPercentage(market.borrowAPY)}
                </text>
                <text x={kinkX - 6} y={Y0 - 12} textAnchor="end" fill="#55635B" fontSize="11">Kink</text>
                <text x={X0} y={Y0 + 18} fill="#55635B" fontSize="11" className="font-data">0%</text>
                <text x={X1} y={Y0 + 18} textAnchor="end" fill="#55635B" fontSize="11" className="font-data">100%</text>
                <text x={(X0 + X1) / 2} y={Y0 + 28} textAnchor="middle" fill="#55635B" fontSize="11">Utilization</text>
                <text x={X0 + 6} y={Y1 - 8} fill="#55635B" fontSize="11">Borrow APY</text>
            </svg>
        );
    } else if (isLoading) {
        chart = <Skeleton className="h-44 w-full max-w-[640px] bg-line" />;
    } else {
        chart = (
            <p role="alert" className="text-sm text-risk">
                Could not read this market&apos;s rate model{error ? '. Try again in a moment.' : '.'}
            </p>
        );
    }

    return (
        <section aria-labelledby="curve-title" className="ledger-card flex flex-wrap gap-x-10 gap-y-6 p-4 md:p-6">
            <div className="flex min-w-0 flex-[2_1_300px] flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 id="curve-title" className="flex items-center gap-2.5 font-display text-lg font-semibold">
                        <TokenIcon symbol={market.symbol} size="sm" />
                        {market.symbol} interest rate curve
                    </h2>
                    {choices && onChoose && (
                        <div role="group" aria-label="Rate curve market" className="flex gap-1.5">
                            {choices.map((m) => (
                                <button
                                    key={m.symbol}
                                    type="button"
                                    aria-pressed={m.symbol === market.symbol}
                                    onClick={() => onChoose(m)}
                                    className={cn(
                                        'min-h-11 cursor-pointer rounded-full border px-3 text-[13px] font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                        m.symbol === market.symbol ? 'border-ink bg-ink text-white' : 'border-line-strong text-ink'
                                    )}
                                >
                                    {m.symbol}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                {chart}
            </div>
            <dl className="flex min-w-0 flex-[1_1_240px] flex-col gap-2.5 text-sm">
                {curve && (
                    <>
                        <Row label="Base rate (APR)" value={formatPercentage(curve.baseRate)} />
                        <Row label="Slope 1, to the kink" value={formatPercentage(curve.slope1)} />
                        <Row label="Kink" value={formatPercentage(curve.optimalUtilization)} />
                        <Row label="Slope 2, above the kink" value={formatPercentage(curve.slope2)} />
                        <Row label="Reserve factor" value={formatPercentage(curve.reserveFactor)} />
                    </>
                )}
                <div className="flex flex-col gap-2.5 border-t border-line pt-2.5">
                    <Row label="Supply cap" value={cap(market.supplyCap, market.totalSupplied, market.symbol)} />
                    <Row label="Borrow cap" value={cap(market.borrowCap, market.totalBorrowed, market.symbol)} />
                    <Row label="Borrowing" value={market.borrowFrozen ? 'Paused' : 'Open'} />
                    <Row label="Price feed" value={market.priceAvailable ? 'Available' : 'Unavailable'} />
                </div>
            </dl>
        </section>
    );
};

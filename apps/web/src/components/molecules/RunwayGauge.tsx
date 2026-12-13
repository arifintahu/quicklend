import React from 'react';
import { cn } from '@/lib/utils';

/** Health factors the gauge spans; values outside are pinned to its ends. */
const GAUGE_MIN = 0.75;
const GAUGE_MAX = 3;
const span = GAUGE_MAX - GAUGE_MIN;

/** Horizontal position (0..100) of a health factor on the gauge. */
export const gaugePosition = (healthFactor: number): number =>
    Math.min(100, Math.max(0, ((healthFactor - GAUGE_MIN) / span) * 100));

const LIQUIDATION_WIDTH = `${((1 - GAUGE_MIN) / span) * 100}%`;
const CAUTION_WIDTH = `${((1.5 - 1) / span) * 100}%`;

interface RunwayGaugeProps {
    /** Current health factor; omit for an empty (no position) gauge. */
    healthFactor?: number;
    /** Label on the marker, e.g. "You · 2.14". */
    markerLabel?: string;
    /** A second, dotted marker for a what-if scenario. */
    projectedHealthFactor?: number;
    /** Text for screen readers describing the reading. */
    description: string;
    variant?: 'live' | 'empty' | 'loading';
}

/**
 * The runway: liquidation, caution and safe zones with the position marked on it. Zones carry
 * text labels beneath, so the reading never depends on colour alone.
 */
export const RunwayGauge: React.FC<RunwayGaugeProps> = ({
    healthFactor,
    markerLabel,
    projectedHealthFactor,
    description,
    variant = 'live',
}) => {
    const live = variant === 'live';
    const zone = (color: string) =>
        variant === 'empty' ? 'border-[1.5px] border-dashed border-line-strong' : live ? color : 'bg-line';

    return (
        <div>
            <div className="relative pt-8">
                {live && healthFactor !== undefined && (
                    <div
                        className="absolute top-0 flex -translate-x-1/2 flex-col items-center transition-[left] duration-300 motion-reduce:transition-none"
                        style={{ left: `${Math.min(96, Math.max(4, gaugePosition(healthFactor)))}%` }}
                    >
                        {markerLabel && (
                            <span className="whitespace-nowrap rounded-md bg-ink px-2 font-data text-sm font-medium text-white">
                                {markerLabel}
                            </span>
                        )}
                        <span aria-hidden="true" className="h-[26px] w-0.5 bg-ink" />
                    </div>
                )}
                {live && projectedHealthFactor !== undefined && (
                    <span
                        aria-hidden="true"
                        className="absolute top-[22px] h-[30px] -translate-x-1/2 border-l-[3px] border-dotted border-ink"
                        style={{ left: `${gaugePosition(projectedHealthFactor)}%` }}
                    />
                )}
                {variant === 'loading' && (
                    <span
                        aria-hidden="true"
                        className="absolute left-0 top-5 h-[38px] w-1 rounded-sm bg-ink motion-safe:animate-[runway-sweep_2.4s_ease-in-out_infinite] motion-reduce:left-1/2"
                    />
                )}
                <div
                    role="img"
                    aria-label={description}
                    className={cn(
                        'flex h-3.5 gap-[3px] rounded-lg outline-offset-2',
                        variant === 'empty' ? 'outline-[1.5px] outline-dashed outline-ink-muted' : 'outline-[1.5px] outline-solid outline-ink'
                    )}
                >
                    <span className={cn('rounded-l-[7px]', zone('bg-zone-liquidation'))} style={{ flex: `0 0 ${LIQUIDATION_WIDTH}` }} />
                    <span className={zone('bg-zone-caution')} style={{ flex: `0 0 ${CAUTION_WIDTH}` }} />
                    <span className={cn('flex-1 rounded-r-[7px]', zone('bg-lime'))} />
                </div>
            </div>
            <div aria-hidden="true" className="mt-2 flex text-[13px] text-ink-muted">
                <span style={{ flex: `0 0 ${LIQUIDATION_WIDTH}` }}>Liq.</span>
                <span style={{ flex: `0 0 ${CAUTION_WIDTH}` }}>
                    <span className="hidden sm:inline"><span className="font-data">1.0</span> · </span>Caution
                </span>
                <span className="flex-1">
                    <span className="hidden sm:inline"><span className="font-data">1.5</span> · </span>Safe
                </span>
            </div>
        </div>
    );
};

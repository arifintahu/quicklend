'use client';

import { AlertTriangle } from 'lucide-react';
import type { MarketData } from '@/hooks/useMarkets';

/** Shown when any market's price feed cannot be read (stale or down). */
export function PriceFeedWarning({ markets }: { markets: MarketData[] }) {
    const unavailable = markets.filter((m) => !m.priceAvailable).map((m) => m.symbol);
    if (unavailable.length === 0) return null;

    return (
        <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-xl border border-[#FFB800]/30 bg-[#FFB800]/10 p-4 text-sm text-[#FFB800]"
        >
            <AlertTriangle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
            <p>
                Price feed unavailable for {unavailable.join(', ')}. USD values for{' '}
                {unavailable.length === 1 ? 'it are' : 'them are'} hidden and totals may be incomplete. Borrowing is
                paused until the feed recovers; supplying, repaying and withdrawing without debt still work.
            </p>
        </div>
    );
}

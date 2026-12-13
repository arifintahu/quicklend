"use client";

import React, { useState } from 'react';
import { Skeleton } from '@/components/atoms/Skeleton';
import { PriceFeedWarning } from '@/components/molecules/PriceFeedWarning';
import type { ActionType } from '@/components/organisms/ActionCard';
import { ActionCardHost } from '@/components/organisms/ActionCardHost';
import { MarketsTable } from '@/components/organisms/MarketsTable';
import { PageShell } from '@/components/organisms/PageShell';
import { RateCurveCard } from '@/components/organisms/RateCurveCard';
import { useSettings } from '@/contexts/SettingsContext';
import { useActionModal } from '@/hooks/useActionModal';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useMarkets, type MarketData } from '@/hooks/useMarkets';
import { useUserPositions } from '@/hooks/useUserPositions';
import { useWallet } from '@/hooks/useWallet';
import { formatCurrency } from '@/lib/utils';

const Tile: React.FC<{ label: string; value: string; note: string; isLoading: boolean }> = ({ label, value, note, isLoading }) => (
    <div className="ledger-card min-w-0 px-3.5 py-3 md:flex-[1_1_220px] md:px-5 md:py-4">
        <div className="text-sm text-ink-muted">{label}</div>
        {isLoading ? (
            <Skeleton className="my-1 h-8 w-32 bg-line" />
        ) : (
            <div className="font-data text-[17px] font-medium tabular-nums md:text-[26px]">{value}</div>
        )}
        <div className="text-xs text-ink-muted md:text-[13px]">{note}</div>
    </div>
);

export default function MarketsPage() {
    const { markets, isLoading } = useMarkets();
    const { positions: userPositions, isConnected } = useUserPositions();
    const { openConnectModal } = useWallet();
    const { settings } = useSettings();
    const mode = settings.viewMode;
    const modal = useActionModal(markets, userPositions);
    const [searchTerm, setSearchTerm] = useState('');
    const [curveSymbol, setCurveSymbol] = useState<string | null>(null);
    const isMobile = useIsMobile();

    // USD totals only count markets with a readable price; the warning above names the others.
    const priced = markets.filter((m) => m.priceAvailable);
    const usd = (pick: (m: MarketData) => number) => priced.reduce((sum, m) => sum + pick(m) * m.price, 0);
    const supplied = usd((m) => m.totalSupplied);
    const borrowed = usd((m) => m.totalBorrowed);
    const available = usd((m) => m.availableLiquidity);

    const query = searchTerm.trim().toLowerCase();
    const filtered = markets.filter((m) => m.symbol.toLowerCase().includes(query));
    const curveMarket = markets.find((m) => m.symbol === curveSymbol) ?? markets[0];

    const openAction = (asset: MarketData, action: ActionType) => {
        if (!isConnected) {
            openConnectModal?.();
            return;
        }
        modal.setSelectedAsset({ asset, action });
    };

    return (
        <PageShell
            title="Markets"
            description="Every asset you can supply or borrow. Rates are variable and move with how much of each pool is in use."
            shortDescription="Supply to earn, borrow against collateral."
            actions={
                <div className="flex w-full flex-col gap-1.5 md:w-[300px]">
                    <label htmlFor="market-search" className="text-sm font-medium">
                        Search assets
                    </label>
                    <input
                        id="market-search"
                        type="search"
                        placeholder="USDC, WETH…"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-11 rounded-[10px] border border-line-strong bg-card px-3.5 text-[15px] text-ink placeholder:text-ink-muted focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    />
                </div>
            }
            overlays={<ActionCardHost modal={modal} />}
        >
            <PriceFeedWarning markets={markets} />

            <section aria-label="Protocol totals" className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap md:gap-5 [&>*:last-child]:col-span-2">
                <Tile label="Total market size" value={formatCurrency(supplied)} note={`Supplied across ${markets.length} markets`} isLoading={isLoading} />
                <Tile label="Total available" value={formatCurrency(available)} note="Ready to borrow or withdraw" isLoading={isLoading} />
                <Tile
                    label="Total borrows"
                    value={formatCurrency(borrowed)}
                    note={supplied > 0 ? `${Math.round((borrowed / supplied) * 100)}% of supplied funds in use` : 'Nothing borrowed yet'}
                    isLoading={isLoading}
                />
            </section>

            <section aria-labelledby="markets-list-title" className={isMobile ? undefined : 'ledger-card'}>
                <h2 id="markets-list-title" className="sr-only">
                    All markets
                </h2>
                {isLoading ? (
                    <div role="status" className="flex flex-col gap-3 p-5">
                        <span className="sr-only">Loading markets</span>
                        <Skeleton className="h-10 w-full bg-line" />
                        <Skeleton className="h-10 w-full bg-line" />
                        <Skeleton className="h-10 w-full bg-line" />
                    </div>
                ) : filtered.length === 0 ? (
                    <p className="p-8 text-center text-ink-muted">
                        {markets.length === 0 ? 'No markets are listed on this network yet.' : `No markets match “${searchTerm}”.`}
                    </p>
                ) : (
                    <MarketsTable
                        mode={mode}
                        markets={filtered}
                        onAction={openAction}
                        curveSymbol={curveMarket?.symbol}
                        onShowCurve={(m) => setCurveSymbol(m.symbol)}
                    />
                )}
            </section>

            {mode === 'simple' ? (
                <p className="max-w-[70ch] text-[15px] text-ink-muted">
                    “You earn” is the yearly rate for supplying. “You pay” is the yearly rate for borrowing. Switch to Pro for
                    prices, utilization, risk parameters and rate curves.
                </p>
            ) : (
                curveMarket && (
                    <RateCurveCard
                        market={curveMarket}
                        choices={isMobile ? markets : undefined}
                        onChoose={(m) => setCurveSymbol(m.symbol)}
                    />
                )
            )}
        </PageShell>
    );
}

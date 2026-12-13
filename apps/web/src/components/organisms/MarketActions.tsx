'use client';

import React from 'react';
import Link from 'next/link';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import type { ActionType } from '@/components/organisms/ActionCard';
import { MarketsTable } from '@/components/organisms/MarketsTable';
import type { ViewMode } from '@/contexts/SettingsContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import type { MarketData } from '@/hooks/useMarkets';
import { formatPercentage } from '@/lib/utils';

interface MarketActionsProps {
    mode: ViewMode;
    markets: MarketData[];
    onAction: (asset: MarketData, action: ActionType) => void;
}

const AssetCell: React.FC<{ symbol: string }> = ({ symbol }) => (
    <th scope="row" className="font-semibold">
        <span className="flex items-center gap-2.5">
            <TokenIcon symbol={symbol} size="sm" />
            {symbol}
        </span>
    </th>
);

/** Starting points: guided Earn and Borrow cards in Simple mode, the full markets table in Pro. */
/** Phones: one card per goal, a row per asset. */
const PhoneGoal: React.FC<{
    tone: 'earn' | 'owe';
    kicker: string;
    lead: string;
    rest: string;
    markets: MarketData[];
    rate: (m: MarketData) => number;
    action: ActionType;
    onAction: MarketActionsProps['onAction'];
}> = ({ tone, kicker, lead, rest, markets, rate, action, onAction }) => (
    <div className="ledger-card flex flex-col gap-2 px-3.5 pt-3.5">
        <span className={`font-display text-xs font-semibold uppercase tracking-wide ${tone === 'earn' ? 'text-earn' : 'text-owe'}`}>{kicker}</span>
        <p className="text-[15px]">
            <strong>{lead}</strong> <span className="text-ink-muted">{rest}</span>
        </p>
        <ul>
            {markets.map((m) => (
                <li key={m.symbol} className="flex items-center gap-2.5 border-t border-line py-2.5">
                    <TokenIcon symbol={m.symbol} size="sm" />
                    <strong className="flex-1">{m.symbol}</strong>
                    <span className={`font-data text-sm ${tone === 'earn' ? 'text-earn' : 'text-owe'}`}>{formatPercentage(rate(m))} APY</span>
                    <button
                        type="button"
                        className={`btn-ledger px-3.5 ${action === 'supply' ? 'btn-ledger-primary' : ''}`}
                        aria-label={`${action === 'supply' ? 'Supply' : 'Borrow'} ${m.symbol}`}
                        onClick={() => onAction(m, action)}
                    >
                        {action === 'supply' ? 'Supply' : 'Borrow'}
                    </button>
                </li>
            ))}
        </ul>
    </div>
);

export const MarketActions: React.FC<MarketActionsProps> = ({ mode, markets, onAction }) => {
    const isMobile = useIsMobile();
    if (markets.length === 0) return null;

    if (isMobile && mode === 'pro') {
        return (
            <section aria-labelledby="markets-title" className="flex flex-col gap-2.5">
                <div className="flex items-baseline justify-between">
                    <h2 id="markets-title" className="font-display text-[19px] font-semibold">
                        Markets
                    </h2>
                    <Link href="/markets" className="text-sm font-semibold text-earn underline-offset-2 hover:underline">
                        All markets
                    </Link>
                </div>
                <MarketsTable mode="pro" markets={markets} onAction={onAction} />
            </section>
        );
    }

    if (isMobile) {
        return (
            <section aria-labelledby="actions-title" className="flex flex-col gap-2.5">
                <h2 id="actions-title" className="font-display text-[19px] font-semibold">
                    What would you like to do?
                </h2>
                <PhoneGoal
                    tone="earn"
                    kicker="Earn"
                    lead="Supply and earn interest."
                    rest="With no loan, you can withdraw any time."
                    markets={markets}
                    rate={(m) => m.supplyAPY}
                    action="supply"
                    onAction={onAction}
                />
                <PhoneGoal
                    tone="owe"
                    kicker="Borrow"
                    lead="Borrow against your supply."
                    rest="See how it moves your runway before you sign."
                    markets={markets}
                    rate={(m) => m.borrowAPY}
                    action="borrow"
                    onAction={onAction}
                />
            </section>
        );
    }

    if (mode === 'pro') {
        return (
            <section aria-labelledby="markets-title" className="ledger-card">
                <h2 id="markets-title" className="px-4 pb-1.5 pt-4 font-display text-lg font-semibold">
                    Markets
                </h2>
                <MarketsTable mode="pro" markets={markets} onAction={onAction} />
            </section>
        );
    }

    return (
        <section aria-labelledby="actions-title" className="flex flex-col gap-4">
            <h2 id="actions-title" className="font-display text-[22px] font-semibold">
                What would you like to do?
            </h2>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                <div className="ledger-card flex min-w-0 flex-col gap-3 p-6">
                    <span className="text-[13px] font-semibold uppercase tracking-wide text-earn">Earn</span>
                    <h3 className="font-display text-xl font-semibold">Supply assets and earn interest</h3>
                    <p className="text-[15px] text-ink-muted">
                        Deposit tokens into a market. Interest adds up every block, and with no loan you can withdraw any time.
                    </p>
                    <table className="ledger-table">
                        <thead>
                            <tr>
                                <th scope="col">Asset</th>
                                <th scope="col">You earn</th>
                                <th scope="col"><span className="sr-only">Action</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {markets.map((m) => (
                                <tr key={m.symbol}>
                                    <AssetCell symbol={m.symbol} />
                                    <td className="font-data text-earn">{formatPercentage(m.supplyAPY)} APY</td>
                                    <td className="text-right">
                                        <button type="button" className="btn-ledger btn-ledger-primary" onClick={() => onAction(m, 'supply')}>
                                            Supply
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="ledger-card flex min-w-0 flex-col gap-3 p-6">
                    <span className="text-[13px] font-semibold uppercase tracking-wide text-owe">Borrow</span>
                    <h3 className="font-display text-xl font-semibold">Borrow against what you supplied</h3>
                    <p className="text-[15px] text-ink-muted">
                        Keep your tokens and take a loan on top of them. You see how each amount moves your runway before you sign.
                    </p>
                    <table className="ledger-table">
                        <thead>
                            <tr>
                                <th scope="col">Asset</th>
                                <th scope="col">You pay</th>
                                <th scope="col"><span className="sr-only">Action</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {markets.map((m) => (
                                <tr key={m.symbol}>
                                    <AssetCell symbol={m.symbol} />
                                    <td className="font-data text-owe">{formatPercentage(m.borrowAPY)} APY</td>
                                    <td className="text-right">
                                        <button type="button" className="btn-ledger" onClick={() => onAction(m, 'borrow')}>
                                            Borrow
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </section>
    );
};

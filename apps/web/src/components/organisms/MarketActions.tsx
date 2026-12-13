import React from 'react';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import type { ActionType } from '@/components/organisms/ActionCard';
import { MarketsTable } from '@/components/organisms/MarketsTable';
import type { ViewMode } from '@/contexts/SettingsContext';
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
export const MarketActions: React.FC<MarketActionsProps> = ({ mode, markets, onAction }) => {
    if (markets.length === 0) return null;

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

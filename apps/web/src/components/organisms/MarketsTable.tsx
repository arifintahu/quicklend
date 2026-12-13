import React from 'react';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import type { ActionType } from '@/components/organisms/ActionCard';
import type { ViewMode } from '@/contexts/SettingsContext';
import type { MarketData } from '@/hooks/useMarkets';
import { utilization } from '@/lib/calculations';
import { cn, formatCurrency, formatPercentage, formatUsdValue } from '@/lib/utils';

interface MarketsTableProps {
    mode: ViewMode;
    markets: MarketData[];
    onAction: (asset: MarketData, action: ActionType) => void;
    /** Pro only: the market whose rate curve is shown, and how to pick another. */
    curveSymbol?: string;
    onShowCurve?: (asset: MarketData) => void;
}

const AssetCell: React.FC<{ symbol: string }> = ({ symbol }) => (
    <th scope="row" className="font-semibold">
        <span className="flex items-center gap-2.5">
            <TokenIcon symbol={symbol} size="sm" />
            {symbol}
        </span>
    </th>
);

const Actions: React.FC<{ market: MarketData; onAction: MarketsTableProps['onAction'] }> = ({ market, onAction }) => (
    <div className="flex justify-end gap-2">
        <button type="button" className="btn-ledger btn-ledger-primary" onClick={() => onAction(market, 'supply')}>
            Supply
        </button>
        <button
            type="button"
            className="btn-ledger"
            onClick={() => onAction(market, 'borrow')}
            title={market.borrowFrozen ? `Borrowing ${market.symbol} is paused` : undefined}
        >
            Borrow
        </button>
    </div>
);

/** Every market with its rates. Simple: what you earn and pay. Pro: sizes, utilization and risk parameters. */
export const MarketsTable: React.FC<MarketsTableProps> = ({ mode, markets, onAction, curveSymbol, onShowCurve }) => {
    if (mode === 'simple') {
        return (
            <div className="overflow-x-auto">
                <table className="ledger-table min-w-[640px]">
                    <thead>
                        <tr>
                            <th scope="col">Asset</th>
                            <th scope="col">You earn (APY)</th>
                            <th scope="col">You pay (APY)</th>
                            <th scope="col">Available</th>
                            <th scope="col"><span className="sr-only">Actions</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        {markets.map((m) => (
                            <tr key={m.symbol}>
                                <AssetCell symbol={m.symbol} />
                                <td className="font-data text-earn">{formatPercentage(m.supplyAPY)}</td>
                                <td className="font-data text-owe">{formatPercentage(m.borrowAPY)}</td>
                                <td className="font-data tabular-nums">{formatUsdValue(m.availableLiquidity, m)}</td>
                                <td><Actions market={m} onAction={onAction} /></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="ledger-table min-w-[1040px]">
                <thead>
                    <tr>
                        <th scope="col">Asset</th>
                        <th scope="col">Price</th>
                        <th scope="col">Total supplied</th>
                        <th scope="col">Supply APY</th>
                        <th scope="col">Total borrowed</th>
                        <th scope="col">Borrow APY</th>
                        <th scope="col">Utilization</th>
                        <th scope="col">LTV / Liq.</th>
                        <th scope="col"><span className="sr-only">Actions</span></th>
                    </tr>
                </thead>
                <tbody>
                    {markets.map((m) => {
                        const used = utilization(m);
                        const showing = curveSymbol === m.symbol;
                        return (
                            <tr key={m.symbol}>
                                <AssetCell symbol={m.symbol} />
                                <td className="font-data tabular-nums">{m.priceAvailable ? formatCurrency(m.price) : '—'}</td>
                                <td className="font-data tabular-nums">{formatUsdValue(m.totalSupplied, m)}</td>
                                <td className="font-data text-earn">{formatPercentage(m.supplyAPY)}</td>
                                <td className="font-data tabular-nums">{formatUsdValue(m.totalBorrowed, m)}</td>
                                <td className="font-data text-owe">{formatPercentage(m.borrowAPY)}</td>
                                <td>
                                    <div className="font-data">{formatPercentage(used)}</div>
                                    <div aria-hidden="true" className="h-1 rounded-sm bg-line">
                                        <div className="h-1 rounded-sm bg-ink" style={{ width: `${Math.min(100, used * 100)}%` }} />
                                    </div>
                                </td>
                                <td className="font-data">
                                    {Math.round(m.ltv * 100)} / {Math.round(m.liquidationThreshold * 100)}
                                </td>
                                <td>
                                    <div className="flex justify-end gap-2">
                                        {onShowCurve && (
                                            <button
                                                type="button"
                                                aria-pressed={showing}
                                                aria-label={`Show ${m.symbol} rate curve`}
                                                onClick={() => onShowCurve(m)}
                                                className={cn('btn-ledger', showing && 'border-ink bg-raised')}
                                            >
                                                Curve
                                            </button>
                                        )}
                                        <Actions market={m} onAction={onAction} />
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

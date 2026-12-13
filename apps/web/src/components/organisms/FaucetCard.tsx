'use client';

import { Droplets, Loader2 } from 'lucide-react';
import { useLendingActions } from '@/hooks/useLendingActions';
import type { MarketData } from '@/hooks/useMarkets';
import { IS_TEST_NETWORK, appChain } from '@/lib/wagmi';

interface FaucetCardProps {
    markets: MarketData[];
}

/** Testnet-only: mints QuickLend test tokens (fixed amount, once per day per address). */
export function FaucetCard({ markets }: FaucetCardProps) {
    const { faucet, isPending, isConfirming, isSuccess, error } = useLendingActions();

    if (!IS_TEST_NETWORK || markets.length === 0) return null;

    const busy = isPending || isConfirming;
    const status = error
        ? error.message.includes('FaucetCooldown')
            ? 'Already claimed today. Try again in 24h.'
            : 'Faucet request failed.'
        : isSuccess
            ? 'Tokens sent to your wallet.'
            : null;

    return (
        <section aria-labelledby="faucet-title" className="ledger-card flex flex-col justify-between gap-4 px-5 py-4 md:flex-row md:items-center">
            <div className="flex items-center gap-3">
                <Droplets className="shrink-0 text-ink-muted" size={22} aria-hidden="true" />
                <div>
                    <h2 id="faucet-title" className="font-semibold text-ink">Test tokens</h2>
                    <p className="text-sm text-ink-muted">
                        Get free test tokens on {appChain.name}. Gas needs the network&apos;s native token from a public faucet.
                    </p>
                    {status && (
                        <p role="status" className="mt-1 text-xs text-ink">
                            {status}
                        </p>
                    )}
                </div>
            </div>
            <div className="flex gap-2 max-md:[&>*]:flex-1 md:flex-wrap">
                {markets.map((m) => (
                    <button
                        type="button"
                        key={m.asset}
                        className="btn-ledger"
                        disabled={busy}
                        onClick={() => faucet(m.asset)}
                        aria-label={`Get test ${m.symbol}`}
                    >
                        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
                        {m.symbol}
                    </button>
                ))}
            </div>
        </section>
    );
}

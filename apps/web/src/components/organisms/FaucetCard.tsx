'use client';

import { Droplets, Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/atoms/GlassCard';
import { Button } from '@/components/atoms/Button';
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
        <GlassCard className="mb-8 flex flex-col md:flex-row md:items-center gap-4 justify-between" animate={false}>
            <div className="flex items-center gap-3">
                <Droplets className="text-[#00F0FF]" size={22} aria-hidden="true" />
                <div>
                    <h2 className="text-white font-semibold">Test tokens</h2>
                    <p className="text-sm text-gray-400">
                        Get free test tokens on {appChain.name}. Gas needs the network&apos;s native token from a public faucet.
                    </p>
                    {status && (
                        <p role="status" className="text-xs text-gray-300 mt-1">
                            {status}
                        </p>
                    )}
                </div>
            </div>
            <div className="flex flex-wrap gap-2">
                {markets.map((m) => (
                    <Button
                        key={m.asset}
                        size="sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => faucet(m.asset)}
                        aria-label={`Get test ${m.symbol}`}
                    >
                        {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : null}
                        {m.symbol}
                    </Button>
                ))}
            </div>
        </GlassCard>
    );
}

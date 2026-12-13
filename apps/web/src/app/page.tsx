"use client";

import React from 'react';
import { AnimatePresence } from 'framer-motion';
import { PriceFeedWarning } from '@/components/molecules/PriceFeedWarning';
import { AccountSummary } from '@/components/organisms/AccountSummary';
import type { ActionType } from '@/components/organisms/ActionCard';
import { ActionCardHost } from '@/components/organisms/ActionCardHost';
import { FaucetCard } from '@/components/organisms/FaucetCard';
import { MarketActions } from '@/components/organisms/MarketActions';
import { PageShell } from '@/components/organisms/PageShell';
import { PositionsList } from '@/components/organisms/PositionsList';
import { RunwayCard } from '@/components/organisms/RunwayCard';
import { WelcomeModal } from '@/components/organisms/WelcomeModal';
import { useSettings } from '@/contexts/SettingsContext';
import { useActionModal } from '@/hooks/useActionModal';
import type { MarketData } from '@/hooks/useMarkets';
import { useMarkets } from '@/hooks/useMarkets';
import { useUserPositions } from '@/hooks/useUserPositions';
import { useStoredValue, writeStoredValue } from '@/hooks/useStoredValue';
import { useWallet } from '@/hooks/useWallet';

const WELCOMED_KEY = 'quicklend_welcomed';

export default function Dashboard() {
    const { markets, isLoading: marketsLoading } = useMarkets();
    const { positions: userPositions, isConnected, isLoading: positionsLoading } = useUserPositions();
    const { openConnectModal } = useWallet();
    const { settings } = useSettings();
    const mode = settings.viewMode;
    const modal = useActionModal(markets, userPositions);
    const { setSelectedAsset, healthData } = modal;

    // Shown once per browser. Undefined while hydrating, so the server and first client render agree.
    const showWelcome = useStoredValue(WELCOMED_KEY) === null;
    const handleCloseWelcome = () => writeStoredValue(WELCOMED_KEY, '1');

    const hasSupply = userPositions.some((p) => p.suppliedAmount > 0);
    // From balances, not USD totals: a missing price feed must not hide a loan.
    const hasDebt = userPositions.some((p) => p.borrowedAmount > 0);
    const collateral = userPositions
        .filter((p) => p.isCollateral && p.suppliedAmount > 0)
        .flatMap((p) => markets.filter((m) => m.symbol === p.symbol))
        .map(({ symbol, price, priceAvailable }) => ({ symbol, price, priceAvailable }));
    const bestSupply = markets.reduce<MarketData | undefined>(
        (best, m) => (best === undefined || m.supplyAPY > best.supplyAPY ? m : best),
        undefined
    );
    const isLoading = marketsLoading || (isConnected && positionsLoading);

    const openAction = (asset: MarketData, action: ActionType) => {
        if (!isConnected) {
            openConnectModal?.();
            return;
        }
        setSelectedAsset({ asset, action });
    };

    return (
        <PageShell
            title="Dashboard"
            shortDescription="How safe you are, at a glance."
            overlays={
                <>
                    <ActionCardHost modal={modal} />
                    <AnimatePresence>
                        {showWelcome && <WelcomeModal onClose={handleCloseWelcome} />}
                    </AnimatePresence>
                </>
            }
        >
            <PriceFeedWarning markets={markets} />
            {isConnected && <FaucetCard markets={markets} />}

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                <RunwayCard
                    mode={mode}
                    isLoading={isLoading}
                    isConnected={isConnected}
                    hasSupply={hasSupply}
                    hasDebt={hasDebt}
                    healthFactor={healthData.healthFactor}
                    health={healthData}
                    collateral={collateral}
                    onConnect={openConnectModal}
                    onSupplyFirst={bestSupply ? () => openAction(bestSupply, 'supply') : undefined}
                />
                <AccountSummary health={healthData} isConnected={isConnected} isLoading={isLoading} />
            </div>

            {isConnected && (
                <PositionsList mode={mode} positions={userPositions} markets={markets} onAction={openAction} />
            )}

            <MarketActions mode={mode} markets={markets} onAction={openAction} />
        </PageShell>
    );
}

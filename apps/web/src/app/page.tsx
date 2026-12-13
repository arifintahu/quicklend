"use client";

import React, { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { PriceFeedWarning } from '@/components/molecules/PriceFeedWarning';
import { AccountSummary } from '@/components/organisms/AccountSummary';
import { ActionCard, type ActionType } from '@/components/organisms/ActionCard';
import { AppHeader } from '@/components/organisms/AppHeader';
import { FaucetCard } from '@/components/organisms/FaucetCard';
import { MarketActions } from '@/components/organisms/MarketActions';
import { PositionsList } from '@/components/organisms/PositionsList';
import { RunwayCard } from '@/components/organisms/RunwayCard';
import { WelcomeModal } from '@/components/organisms/WelcomeModal';
import { useSettings } from '@/contexts/SettingsContext';
import { useActionModal } from '@/hooks/useActionModal';
import type { MarketData } from '@/hooks/useMarkets';
import { useMarkets } from '@/hooks/useMarkets';
import { useUserPositions } from '@/hooks/useUserPositions';
import { useWallet } from '@/hooks/useWallet';

export default function Dashboard() {
    const { markets, isLoading: marketsLoading } = useMarkets();
    const { positions: userPositions, isConnected, isLoading: positionsLoading } = useUserPositions();
    const { openConnectModal } = useWallet();
    const { settings } = useSettings();
    const mode = settings.viewMode;
    const {
        selectedAsset,
        setSelectedAsset,
        healthData,
        handleAction,
        calculateProjectedHF,
        calculateProjectedLiquidationPrice,
        getMaxAmount,
        getBlockedReason,
    } = useActionModal(markets, userPositions);

    const [showWelcome, setShowWelcome] = useState(() => {
        if (typeof window !== 'undefined') {
            return !localStorage.getItem('quicklend_welcomed');
        }
        return false;
    });

    const handleCloseWelcome = () => {
        localStorage.setItem('quicklend_welcomed', '1');
        setShowWelcome(false);
    };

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
        <div className="min-h-screen min-w-0 flex-1 bg-paper text-ink">
            <AppHeader />

            <main className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 pb-16 pt-8 md:px-6">
                <h1 className="sr-only">Dashboard</h1>

                <PriceFeedWarning markets={markets} tone="light" />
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
            </main>

            {selectedAsset && (
                <ActionCard
                    asset={selectedAsset.asset}
                    action={selectedAsset.action}
                    currentHealthFactor={healthData.healthFactor}
                    maxAmount={getMaxAmount()}
                    onClose={() => setSelectedAsset(null)}
                    onConfirm={handleAction}
                    calculateProjectedHealthFactor={(amount, action) => calculateProjectedHF(amount, action, selectedAsset.asset)}
                    currentLiquidationPrice={healthData.liquidationPrice}
                    calculateProjectedLiquidationPrice={(amount, action) => calculateProjectedLiquidationPrice(amount, action, selectedAsset.asset)}
                    getBlockedReason={getBlockedReason}
                />
            )}

            <AnimatePresence>
                {showWelcome && <WelcomeModal onClose={handleCloseWelcome} />}
            </AnimatePresence>
        </div>
    );
}

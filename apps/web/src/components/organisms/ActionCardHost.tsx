import React from 'react';
import { ActionCard } from '@/components/organisms/ActionCard';
import type { useActionModal } from '@/hooks/useActionModal';

/** Renders the ActionCard for whatever `useActionModal` has selected, or nothing. */
export const ActionCardHost: React.FC<{ modal: ReturnType<typeof useActionModal> }> = ({ modal }) => {
    const { selectedAsset } = modal;
    if (!selectedAsset) return null;
    return (
        <ActionCard
            asset={selectedAsset.asset}
            action={selectedAsset.action}
            currentHealthFactor={modal.healthData.healthFactor}
            getMaxAmount={modal.getMaxAmount}
            onClose={() => modal.setSelectedAsset(null)}
            onConfirm={modal.handleAction}
            calculateProjectedHealthFactor={(amount, action) => modal.calculateProjectedHF(amount, action, selectedAsset.asset)}
            currentLiquidationPrice={modal.healthData.liquidationPrice}
            calculateProjectedLiquidationPrice={(amount, action) =>
                modal.calculateProjectedLiquidationPrice(amount, action, selectedAsset.asset)
            }
            getBlockedReason={modal.getBlockedReason}
        />
    );
};

'use client';

import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { collateralRunway, healthZone, type CollateralToggleImpact } from '@/lib/calculations';

interface CollateralDialogProps {
    symbol: string;
    currentHealthFactor: number;
    impact: CollateralToggleImpact;
    onCancel: () => void;
    onConfirm: () => void;
}

const runwayText = (hf: number) => `${Math.floor(collateralRunway(hf) * 100)}%`;

/** Confirms turning collateral off, showing how the runway changes. Blocks what the contract would reject. */
export const CollateralDialog: React.FC<CollateralDialogProps> = ({ symbol, currentHealthFactor, impact, onCancel, onConfirm }) => {
    const after = impact.healthFactor;
    const risky = impact.hasDebt && impact.allowed && healthZone(after) !== 'safe';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="collateral-title"
                onKeyDown={(e) => e.key === 'Escape' && onCancel()}
                className="ledger-card flex w-full max-w-md flex-col gap-4 p-6 text-ink"
            >
                <h2 id="collateral-title" className="font-display text-xl font-semibold">
                    Turn off {symbol} as collateral?
                </h2>

                {impact.hasDebt ? (
                    <dl className="flex flex-col gap-2 rounded-xl border border-line bg-paper p-4 text-sm">
                        <div className="flex justify-between gap-4">
                            <dt className="text-ink-muted">Collateral can lose</dt>
                            <dd className="font-data">
                                {runwayText(currentHealthFactor)} → {impact.allowed ? runwayText(after) : '—'}
                            </dd>
                        </div>
                        <div className="flex justify-between gap-4">
                            <dt className="text-ink-muted">Health factor</dt>
                            <dd className="font-data">
                                {currentHealthFactor.toFixed(2)} → {after > 100 ? '—' : after.toFixed(2)}
                            </dd>
                        </div>
                    </dl>
                ) : (
                    <p className="text-[15px] text-ink-muted">
                        You have no debt, so nothing can be liquidated either way. While it is off, you cannot borrow against
                        your {symbol}.
                    </p>
                )}

                {!impact.allowed && (
                    <p role="alert" className="flex gap-2.5 rounded-xl bg-risk-soft p-3 text-sm text-risk">
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                        Without it, your debt would be above your borrow limit, so the protocol would reject this. Repay some
                        debt first.
                    </p>
                )}
                {risky && (
                    <p role="alert" className="flex gap-2.5 rounded-xl bg-owe-soft p-3 text-sm text-owe">
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                        Your runway gets short. A small fall in your other collateral could start a liquidation.
                    </p>
                )}

                <div className="flex gap-3">
                    <button type="button" className="btn-ledger flex-1" onClick={onCancel} autoFocus>
                        Cancel
                    </button>
                    <button type="button" className="btn-ledger btn-ledger-primary flex-1" onClick={onConfirm} disabled={!impact.allowed}>
                        Turn off
                    </button>
                </div>
            </div>
        </div>
    );
};

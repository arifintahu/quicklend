import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AlertTriangle, CheckCircle, Loader2, X } from 'lucide-react';
import { TokenIcon } from '@/components/atoms/TokenIcon';
import { RunwayGauge } from '@/components/molecules/RunwayGauge';
import { MarketData } from '@/hooks/useMarkets';
import { useTokenApproval } from '@/hooks/useTokenApproval';
import { collateralRunway, healthZone, type HealthZone } from '@/lib/calculations';
import { cn, formatCurrency, formatPercentage, formatUsdValue } from '@/lib/utils';

export type ActionType = 'supply' | 'borrow' | 'withdraw' | 'repay';

type Step = 'input' | 'approve' | 'confirm';

interface ActionCardProps {
    asset: MarketData;
    action: ActionType;
    currentHealthFactor: number;
    /** Most the user can enter for an action; asked again when the action is switched inside the card. */
    getMaxAmount: (action: ActionType) => number;
    onClose: () => void;
    onConfirm: (amount: number, action: ActionType) => void;
    calculateProjectedHealthFactor: (amount: number, action: ActionType, asset: MarketData) => number;
    currentLiquidationPrice?: number;
    calculateProjectedLiquidationPrice?: (amount: number, action: ActionType, asset: MarketData) => number | undefined;
    /** Why `action` cannot go through right now (frozen market, cap reached, price unavailable), or null. */
    getBlockedReason?: (action: ActionType) => string | null;
}

/** Health factors at or above this mean there is no debt (the calculation's sentinel is 100). */
const NO_DEBT = 100;
const PRESETS = [0.25, 0.5, 0.75];

const ZONE_LABEL: Record<HealthZone, string> = { safe: 'Safe', caution: 'Caution', liquidation: 'Liquidation risk' };
const ZONE_CHIP: Record<HealthZone, string> = {
    safe: 'bg-earn-soft text-earn',
    caution: 'bg-owe-soft text-owe',
    liquidation: 'bg-risk-soft text-risk',
};
const ZONE_TEXT: Record<HealthZone, string> = { safe: 'text-earn', caution: 'text-owe', liquidation: 'text-risk' };

const VERB: Record<ActionType, string> = { supply: 'Supply', borrow: 'Borrow', withdraw: 'Withdraw', repay: 'Repay' };

const formatHF = (hf: number) => (hf >= NO_DEBT ? 'No debt' : hf.toFixed(2));

const Alert: React.FC<{ tone: 'owe' | 'risk'; children: React.ReactNode }> = ({ tone, children }) => (
    <p
        role="alert"
        className={cn('flex gap-2.5 rounded-xl p-3 text-sm', tone === 'risk' ? 'bg-risk-soft text-risk' : 'bg-owe-soft text-owe')}
    >
        <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{children}</span>
    </p>
);

/**
 * The single multi-step flow for supply, withdraw, borrow and repay: amount (with a live runway
 * preview), token approval when needed, then confirmation. Blocks borrow and withdraw when the
 * projected health factor is below 1.
 */
export const ActionCard: React.FC<ActionCardProps> = ({
    asset,
    action: initialAction,
    currentHealthFactor,
    getMaxAmount,
    onClose,
    onConfirm,
    calculateProjectedHealthFactor,
    currentLiquidationPrice,
    calculateProjectedLiquidationPrice,
    getBlockedReason,
}) => {
    const isSupplyMode = initialAction === 'supply' || initialAction === 'withdraw';
    const [action, setAction] = useState<ActionType>(initialAction);
    const [amount, setAmount] = useState<string>('');
    const [step, setStep] = useState<Step>('input');

    const {
        needsApproval,
        approveMax,
        isApproving,
        isConfirmingApproval,
        isApproved,
        refetchAllowance,
        resetApprove,
    } = useTokenApproval(asset.asset as `0x${string}`);

    const maxAmount = getMaxAmount(action);
    const numAmount = parseFloat(amount) || 0;
    const blockedReason = getBlockedReason?.(action) ?? null;

    const projectedHF = useMemo(() => {
        if (numAmount > 0) return calculateProjectedHealthFactor(numAmount, action, asset);
        return currentHealthFactor;
    }, [numAmount, action, asset, currentHealthFactor, calculateProjectedHealthFactor]);

    const projectedLiqPrice = useMemo(() => {
        if (numAmount > 0 && calculateProjectedLiquidationPrice) {
            return calculateProjectedLiquidationPrice(numAmount, action, asset);
        }
        return currentLiquidationPrice;
    }, [numAmount, action, asset, currentLiquidationPrice, calculateProjectedLiquidationPrice]);

    // When approval confirmed, move to confirm step
    useEffect(() => {
        if (isApproved && step === 'approve') {
            refetchAllowance();
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setStep('confirm');
        }
    }, [isApproved, step, refetchAllowance]);

    // Reset approval state when action type changes (prevents stale isApproved latch)
    useEffect(() => {
        resetApprove();
    }, [action, resetApprove]);

    // Escape key closes modal
    const handleKeyDown = useCallback((e: KeyboardEvent) => {
        if (e.key === 'Escape') onClose();
    }, [onClose]);

    useEffect(() => {
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [handleKeyDown]);

    const handleBackToInput = () => {
        resetApprove();
        setStep('input');
    };

    const safeNeedsApproval = (amt: string): boolean => {
        if (!amt || parseFloat(amt) <= 0) return false;
        try {
            return needsApproval(amt);
        } catch {
            return true;
        }
    };

    const handleActionButtonClick = () => {
        const needsApprovalForAction = (action === 'supply' || action === 'repay') && safeNeedsApproval(amount);
        setStep(needsApprovalForAction ? 'approve' : 'confirm');
    };

    const buttonLabel = `${VERB[action]} ${asset.symbol}`;
    const apyLabel = isSupplyMode ? 'Supply APY' : 'Borrow APY';
    const apyValue = isSupplyMode ? asset.supplyAPY : asset.borrowAPY;

    // Block when the projected HF is below 1 for actions that reduce it.
    const isConfirmBlocked = projectedHF < 1.0 && (action === 'borrow' || action === 'withdraw');
    const hasDebtAfter = projectedHF < NO_DEBT;
    const zone = healthZone(projectedHF);

    const totalSteps = (action === 'supply' || action === 'repay') ? 3 : 2;
    const steps = totalSteps === 3 ? ['Amount', 'Approve if needed', 'Confirm in wallet'] : ['Amount', 'Confirm in wallet'];
    const stepIndex = step === 'input' ? 0 : step === 'approve' ? 1 : totalSteps - 1;

    const heading = (
        <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
                <TokenIcon symbol={asset.symbol} size="lg" />
                <div>
                    <h2 id="action-card-title" className="font-display text-2xl font-semibold">
                        {VERB[action]} {asset.symbol}
                    </h2>
                    <span className="text-sm text-ink-muted">
                        {asset.priceAvailable ? `${formatCurrency(asset.price)} per token` : 'Price unavailable'}
                    </span>
                </div>
            </div>
            <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-line text-ink hover:border-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                <X size={18} aria-hidden="true" />
            </button>
        </div>
    );

    const healthRow = (
        <div className="flex justify-between gap-4">
            <dt className="text-ink-muted">Health Factor</dt>
            <dd className="font-data">
                {numAmount > 0 ? (
                    <>
                        <span className="text-ink-muted">{formatHF(currentHealthFactor)} →</span>{' '}
                        <span className={hasDebtAfter ? ZONE_TEXT[zone] : 'text-earn'}>{formatHF(projectedHF)}</span>
                    </>
                ) : (
                    formatHF(currentHealthFactor)
                )}
            </dd>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/50 p-4">
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="action-card-title"
                className="ledger-card my-auto flex w-full max-w-md flex-col gap-5 p-6 text-ink"
            >
                {heading}

                <ol aria-label="Steps" className="flex gap-2 text-[13px]">
                    {steps.map((label, i) => (
                        <li
                            key={label}
                            aria-current={i === stepIndex ? 'step' : undefined}
                            className={cn(
                                'flex-1 border-t-[3px] pt-1.5',
                                i < stepIndex ? 'border-ink text-ink-muted' : i === stepIndex ? 'border-lime font-semibold' : 'border-line text-ink-muted'
                            )}
                        >
                            {i + 1} · {label}
                        </li>
                    ))}
                </ol>

                {step === 'input' && (
                    <>
                        <div role="group" aria-label="Action" className="grid grid-cols-2 rounded-[10px] border border-line bg-paper p-[3px]">
                            {(isSupplyMode ? (['supply', 'withdraw'] as const) : (['borrow', 'repay'] as const)).map((a) => (
                                <button
                                    key={a}
                                    type="button"
                                    aria-pressed={action === a}
                                    onClick={() => setAction(a)}
                                    className={cn(
                                        'min-h-10 cursor-pointer rounded-lg text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                        action === a ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                                    )}
                                >
                                    {VERB[a]}
                                </button>
                            ))}
                        </div>

                        <div className="flex flex-col gap-2">
                            <div className="flex justify-between text-sm">
                                <label htmlFor="action-amount" className="font-medium">
                                    Amount
                                </label>
                                <span className="text-ink-muted">Max: {formatUsdValue(maxAmount, asset)}</span>
                            </div>
                            <div className="flex items-center gap-3 rounded-xl border border-line-strong bg-paper px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink">
                                <input
                                    id="action-amount"
                                    autoFocus
                                    type="number"
                                    inputMode="decimal"
                                    min="0"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    placeholder="0.00"
                                    className="h-16 min-w-0 flex-1 bg-transparent font-data text-[28px] font-medium text-ink outline-none placeholder:text-ink-muted"
                                />
                                <span className="font-semibold">{asset.symbol}</span>
                            </div>
                            <div role="group" aria-label="Share of the maximum" className="flex gap-2">
                                {PRESETS.map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        className="btn-ledger flex-1"
                                        onClick={() => setAmount((maxAmount * p).toString())}
                                        disabled={maxAmount <= 0}
                                    >
                                        {p * 100}%
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    className="btn-ledger flex-1"
                                    onClick={() => setAmount(maxAmount.toString())}
                                    disabled={maxAmount <= 0}
                                >
                                    MAX
                                </button>
                            </div>
                        </div>

                        <section aria-labelledby="preview-title" className="flex flex-col gap-3.5 rounded-[14px] border border-line p-4">
                            <div className="flex items-center justify-between gap-3">
                                <h3 id="preview-title" className="font-display text-[13px] font-semibold uppercase tracking-wide text-ink-muted">
                                    {numAmount > 0 ? `After this ${action}` : 'Your position now'}
                                </h3>
                                <span className={cn('rounded-full px-3 py-0.5 text-[13px] font-semibold', hasDebtAfter ? ZONE_CHIP[zone] : ZONE_CHIP.safe)}>
                                    {hasDebtAfter ? ZONE_LABEL[zone] : 'No debt'}
                                </span>
                            </div>
                            <p aria-live="polite" className="font-display text-xl font-semibold leading-snug">
                                {!hasDebtAfter ? (
                                    'No debt, so nothing can be liquidated.'
                                ) : zone === 'liquidation' ? (
                                    'This would make your position liquidatable.'
                                ) : (
                                    <>
                                        Your collateral could lose{' '}
                                        <span className={cn('font-data', ZONE_TEXT[zone])}>
                                            {Math.floor(collateralRunway(projectedHF) * 100)}%
                                        </span>{' '}
                                        of its value before liquidation.
                                    </>
                                )}
                            </p>
                            {hasDebtAfter && (
                                <RunwayGauge
                                    healthFactor={projectedHF}
                                    markerLabel={`${numAmount > 0 ? 'After' : 'Now'} · ${projectedHF.toFixed(2)}`}
                                    description={`Health factor ${projectedHF.toFixed(2)} ${numAmount > 0 ? 'after this' : 'now'}. Liquidation happens below 1.0.`}
                                />
                            )}
                            <dl className="flex flex-col gap-2 border-t border-line pt-3 text-sm">
                                {healthRow}
                                {(action === 'borrow' || action === 'repay') && (
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-ink-muted">Liquidation price (est.)</dt>
                                        <dd className="font-data">
                                            {currentLiquidationPrice !== undefined ? formatCurrency(currentLiquidationPrice) : '—'}
                                            {numAmount > 0 && projectedLiqPrice !== undefined && ` → ${formatCurrency(projectedLiqPrice)}`}
                                        </dd>
                                    </div>
                                )}
                                <div className="flex justify-between gap-4">
                                    <dt className="text-ink-muted">{apyLabel} (variable)</dt>
                                    <dd className={cn('font-data', isSupplyMode ? 'text-earn' : 'text-owe')}>{formatPercentage(apyValue)}</dd>
                                </div>
                                {action === 'borrow' && numAmount > 0 && asset.priceAvailable && (
                                    <div className="flex justify-between gap-4">
                                        <dt className="text-ink-muted">Interest on this loan, per year</dt>
                                        <dd className="font-data">≈ {formatCurrency(numAmount * asset.price * asset.borrowAPY)}</dd>
                                    </div>
                                )}
                            </dl>
                        </section>

                        {blockedReason && <Alert tone="owe">{blockedReason}</Alert>}
                        {isConfirmBlocked && (
                            <Alert tone="risk">This amount would bring your health factor below 1.0 and allow liquidation. Choose a smaller amount.</Alert>
                        )}

                        <div className="flex flex-col gap-2">
                            <button
                                type="button"
                                className="btn-ledger btn-ledger-primary min-h-[52px] w-full text-base"
                                onClick={handleActionButtonClick}
                                disabled={!!blockedReason || !amount || numAmount <= 0 || numAmount > maxAmount || isConfirmBlocked}
                            >
                                {numAmount > maxAmount ? 'Exceeds maximum' : buttonLabel}
                            </button>
                            <p className="text-center text-[13px] text-ink-muted">Nothing is sent until you confirm in your wallet.</p>
                        </div>
                    </>
                )}

                {step === 'approve' && (
                    <div className="flex flex-col gap-4">
                        <p className="rounded-xl border border-line bg-paper p-4 text-[15px]">
                            This gives QuickLend permission to use your <strong>{asset.symbol}</strong>. It is a one-time step
                            per token, and it moves nothing yet.
                        </p>
                        {isApproved ? (
                            <p role="status" className="flex items-center gap-2.5 font-semibold text-earn">
                                <CheckCircle size={20} aria-hidden="true" />
                                Approved. Moving to confirmation…
                            </p>
                        ) : (
                            <button
                                type="button"
                                className="btn-ledger btn-ledger-primary min-h-[52px] w-full text-base"
                                onClick={approveMax}
                                disabled={isApproving || isConfirmingApproval}
                            >
                                {isApproving || isConfirmingApproval ? (
                                    <>
                                        <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                                        {isApproving ? 'Approving…' : 'Confirming…'}
                                    </>
                                ) : (
                                    `Approve ${asset.symbol}`
                                )}
                            </button>
                        )}
                        <button
                            type="button"
                            className="btn-ledger w-full"
                            onClick={handleBackToInput}
                            disabled={isApproving || isConfirmingApproval}
                        >
                            Back
                        </button>
                    </div>
                )}

                {step === 'confirm' && (
                    <div className="flex flex-col gap-4">
                        <dl className="flex flex-col gap-2.5 rounded-xl border border-line bg-paper p-4 text-sm">
                            <div className="flex justify-between gap-4">
                                <dt className="text-ink-muted">Action</dt>
                                <dd className="font-semibold">{VERB[action]}</dd>
                            </div>
                            <div className="flex justify-between gap-4">
                                <dt className="text-ink-muted">Amount</dt>
                                <dd className="text-right">
                                    <div className="font-data font-medium">
                                        {numAmount} {asset.symbol}
                                    </div>
                                    <div className="text-xs text-ink-muted">{formatUsdValue(numAmount, asset)}</div>
                                </dd>
                            </div>
                            <div className="border-t border-line pt-2.5">{healthRow}</div>
                        </dl>

                        {projectedHF < 1.5 && projectedHF >= 1.0 && (
                            <Alert tone="owe">Health factor below 1.5. Consider a smaller amount to keep a safer position.</Alert>
                        )}
                        {projectedHF < 1.0 && (
                            <Alert tone="risk">This would bring your health factor below 1.0, making you eligible for liquidation. Transaction blocked.</Alert>
                        )}

                        <button
                            type="button"
                            className="btn-ledger btn-ledger-primary min-h-[52px] w-full text-base"
                            onClick={() => onConfirm(numAmount, action)}
                            disabled={isConfirmBlocked}
                        >
                            Confirm in Wallet
                        </button>
                        <button type="button" className="btn-ledger w-full" onClick={handleBackToInput}>
                            Back
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

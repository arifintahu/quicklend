'use client';

import React from 'react';
import { X } from 'lucide-react';
import { RunwayMark } from '@/components/atoms/RunwayMark';

interface WelcomeModalProps {
    onClose: () => void;
}

const STEPS = [
    {
        tag: 'Supply',
        tone: 'text-earn',
        title: 'Supply assets to earn interest',
        body: 'Deposit tokens and earn interest every block. With no loan, you can withdraw any time.',
    },
    {
        tag: 'Borrow',
        tone: 'text-owe',
        title: 'Borrow against what you supplied',
        body: 'Keep your tokens and take a loan on top of them. You see what each amount does before you sign.',
    },
    {
        tag: 'Stay safe',
        tone: 'text-ink',
        title: 'Watch your safety runway',
        body: 'The dashboard says how much value your collateral can lose before liquidation. Keep it long.',
    },
];

/** First-visit introduction: the three things QuickLend does, then into the app. */
export const WelcomeModal: React.FC<WelcomeModalProps> = ({ onClose }) => (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-ink/50 p-4">
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-title"
            onKeyDown={(e) => e.key === 'Escape' && onClose()}
            className="ledger-card relative my-auto flex w-full max-w-lg flex-col gap-6 p-7 text-ink"
        >
            <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="absolute right-4 top-4 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-[10px] border border-line hover:border-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
                <X size={18} aria-hidden="true" />
            </button>

            <div className="flex flex-col items-start gap-3 pr-12">
                <RunwayMark size={36} />
                <h2 id="welcome-title" className="font-display text-[28px] font-semibold leading-tight">
                    Welcome to QuickLend
                </h2>
                <p className="text-ink-muted">Supply tokens, earn interest, and borrow against your crypto. Your risk is always shown in plain words.</p>
            </div>

            <ol className="flex flex-col gap-3">
                {STEPS.map((s, i) => (
                    <li key={s.tag} className="rounded-xl border border-line bg-paper p-4">
                        <span className={`font-data text-[13px] font-medium ${s.tone}`}>
                            0{i + 1} · {s.tag}
                        </span>
                        <div className="font-semibold">{s.title}</div>
                        <p className="text-sm text-ink-muted">{s.body}</p>
                    </li>
                ))}
            </ol>

            <div className="flex flex-col gap-2">
                <button type="button" className="btn-ledger btn-ledger-primary min-h-[52px] w-full text-base" onClick={onClose} autoFocus>
                    Get started
                </button>
                <p className="text-center text-[13px] text-ink-muted">Non-custodial · Open source · Testnet</p>
            </div>
        </div>
    </div>
);

"use client";

import React from 'react';
import { PageShell } from '@/components/organisms/PageShell';
import { useSettings, type ViewMode } from '@/contexts/SettingsContext';
import { useIsMobile } from '@/hooks/useIsMobile';
import { useWallet } from '@/hooks/useWallet';
import { cn } from '@/lib/utils';
import { appChain, IS_TEST_NETWORK } from '@/lib/wagmi';

const MODES: { value: ViewMode; label: string; note: string }[] = [
    { value: 'simple', label: 'Simple', note: 'Plain words, fewer figures. Good if you are new to DeFi.' },
    { value: 'pro', label: 'Pro', note: 'Every risk parameter, full tables and rate curves.' },
];

const Segmented = <T extends string>({ label, value, options, onChange }: {
    label: string;
    value: T;
    options: readonly { value: T; label: string }[];
    onChange: (v: T) => void;
}) => (
    <div role="group" aria-label={label} className="flex rounded-[10px] border border-line bg-paper p-[3px]">
        {options.map((o) => (
            <button
                key={o.value}
                type="button"
                aria-pressed={value === o.value}
                onClick={() => onChange(o.value)}
                className={cn(
                    'min-h-10 cursor-pointer rounded-lg px-4 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
                    value === o.value ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                )}
            >
                {o.label}
            </button>
        ))}
    </div>
);

const Row: React.FC<{ title: string; note: string; children: React.ReactNode }> = ({ title, note, children }) => (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
        <div className="min-w-0 flex-[1_1_260px]">
            <div className="font-semibold">{title}</div>
            <div className="text-sm text-ink-muted">{note}</div>
        </div>
        {children}
    </div>
);

const Chip: React.FC<{ tone: string; children: React.ReactNode }> = ({ tone, children }) => (
    <span className={cn('rounded-lg px-2 py-0.5 font-data text-xs', tone)}>{children}</span>
);

/** What each mode looks like, shown inside its option card. Decorative: the note says it in words. */
const PREVIEW: Record<ViewMode, React.ReactNode> = {
    simple: (
        <>
            <Chip tone="bg-earn-soft text-earn">You earn 4.80%</Chip>
            <Chip tone="bg-owe-soft text-owe">You pay 6.20%</Chip>
            <span className="self-center text-xs text-ink-muted">“Can lose 53% of its value”</span>
        </>
    ),
    pro: (
        <>
            <Chip tone="bg-raised text-ink">HF 2.14</Chip>
            <Chip tone="bg-raised text-ink">LTV 37.4% / 75%</Chip>
            <Chip tone="bg-raised text-ink">Util. 81%</Chip>
            <Chip tone="bg-raised text-ink">Block 7,412,881</Chip>
        </>
    ),
};

/** Phones: the two modes as large radio cards with a preview of each. */
const ModeCards: React.FC<{ value: ViewMode; onChange: (v: ViewMode) => void }> = ({ value, onChange }) => (
    <fieldset className="flex flex-col gap-2.5">
        <legend className="mb-2.5 font-display text-xs font-semibold uppercase tracking-wide text-ink-muted">How much detail to show</legend>
        {MODES.map((m) => (
            <label
                key={m.value}
                className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-[14px] bg-card p-3.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink',
                    value === m.value ? 'border-2 border-ink' : 'border border-line'
                )}
            >
                <input
                    type="radio"
                    name="view-mode"
                    value={m.value}
                    checked={value === m.value}
                    onChange={() => onChange(m.value)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-ink"
                />
                <span className="flex min-w-0 flex-col gap-2">
                    <span className="font-display text-[17px] font-semibold">{m.label}</span>
                    <span className="text-sm text-ink-muted">{m.note}</span>
                    <span aria-hidden="true" className="flex flex-wrap gap-1.5">
                        {PREVIEW[m.value]}
                    </span>
                </span>
            </label>
        ))}
    </fieldset>
);

/** Phones: the network and wallet, which the phone header does not show in full. */
const ConnectionCard: React.FC = () => {
    const { isConnected, displayAddress, chain, openConnectModal, disconnect, switchToAppChain, isSwitchingChain } = useWallet();
    const wrongNetwork = isConnected && chain?.id !== appChain.id;

    return (
        <section aria-labelledby="connection-title" className="ledger-card px-3.5 py-1">
            <h2 id="connection-title" className="sr-only">
                Connection
            </h2>
            <div className="flex items-center justify-between gap-3 border-b border-line py-3">
                <span className="text-sm text-ink-muted">Network</span>
                {wrongNetwork ? (
                    <button
                        type="button"
                        onClick={switchToAppChain}
                        disabled={isSwitchingChain}
                        className="btn-ledger border-risk text-risk hover:border-risk"
                    >
                        {isSwitchingChain ? 'Switching…' : `Switch to ${appChain.name}`}
                    </button>
                ) : (
                    <span className="inline-flex items-center gap-2 font-semibold">
                        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-earn" />
                        {appChain.name}
                    </span>
                )}
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
                {isConnected ? (
                    <>
                        <span className="text-sm text-ink-muted">
                            Wallet <span className="font-data text-ink">{displayAddress}</span>
                        </span>
                        <button type="button" className="btn-ledger text-risk" onClick={() => disconnect()}>
                            Disconnect
                        </button>
                    </>
                ) : (
                    <>
                        <span className="text-sm text-ink-muted">No wallet connected</span>
                        <button type="button" className="btn-ledger btn-ledger-primary" onClick={openConnectModal}>
                            Connect wallet
                        </button>
                    </>
                )}
            </div>
        </section>
    );
};

export default function SettingsPage() {
    const { settings, updateSettings } = useSettings();
    const isMobile = useIsMobile();

    if (isMobile) {
        return (
            <PageShell title="Settings" description="Saved in this browser." hideModeToggle>
                <ModeCards value={settings.viewMode} onChange={(v) => updateSettings({ viewMode: v })} />
                <p className="-mt-2 text-[13px] text-ink-muted">You can also switch next to each page title.</p>
                <ConnectionCard />
                <p className="text-center text-xs text-ink-muted">
                    QuickLend · Open source{IS_TEST_NETWORK ? ' · Testnet' : ''}
                </p>
            </PageShell>
        );
    }

    return (
        <PageShell title="Settings" description="How much detail QuickLend shows. Saved in this browser.">
            <div className="flex max-w-3xl flex-col gap-6">
                <section aria-labelledby="view-title" className="ledger-card p-6">
                    <h2 id="view-title" className="mb-4 font-display text-lg font-semibold">
                        View
                    </h2>
                    <Row title="Mode" note={MODES.find((m) => m.value === settings.viewMode)?.note ?? ''}>
                        <Segmented label="Mode" value={settings.viewMode} options={MODES} onChange={(v) => updateSettings({ viewMode: v })} />
                    </Row>
                </section>
            </div>
        </PageShell>
    );
}

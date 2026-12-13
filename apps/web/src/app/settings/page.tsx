"use client";

import React, { useState } from 'react';
import { PageShell } from '@/components/organisms/PageShell';
import { useSettings, type ViewMode } from '@/contexts/SettingsContext';
import { cn } from '@/lib/utils';

const LANGUAGES = ['English', 'Spanish', 'French', 'Chinese'];
const CURRENCIES = ['USD', 'EUR', 'GBP'] as const;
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

const Switch: React.FC<{ label: string; checked: boolean; onChange: () => void }> = ({ label, checked, onChange }) => (
    <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onChange}
        className="inline-flex h-11 w-[52px] shrink-0 cursor-pointer items-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
        <span
            aria-hidden="true"
            className={cn('flex h-6 w-11 items-center rounded-full p-[3px] transition-colors', checked ? 'justify-end bg-ink' : 'justify-start bg-line-strong')}
        >
            <span className="h-[18px] w-[18px] rounded-full bg-white" />
        </span>
    </button>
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

export default function SettingsPage() {
    const { settings, updateSettings } = useSettings();
    const [notifications, setNotifications] = useState({ liquidation: true, apySpikes: false });

    return (
        <PageShell title="Settings" description="How QuickLend looks and talks to you. Saved in this browser.">
            <div className="flex max-w-3xl flex-col gap-6">
                <section aria-labelledby="view-title" className="ledger-card p-6">
                    <h2 id="view-title" className="mb-4 font-display text-lg font-semibold">
                        View
                    </h2>
                    <Row title="Mode" note={MODES.find((m) => m.value === settings.viewMode)?.note ?? ''}>
                        <Segmented label="Mode" value={settings.viewMode} options={MODES} onChange={(v) => updateSettings({ viewMode: v })} />
                    </Row>
                </section>

                <section aria-labelledby="prefs-title" className="ledger-card p-6">
                    <h2 id="prefs-title" className="mb-4 font-display text-lg font-semibold">
                        Preferences
                    </h2>
                    <Row title="Display currency" note="Select your preferred currency for display">
                        <Segmented
                            label="Display currency"
                            value={settings.currency}
                            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                            onChange={(c) => updateSettings({ currency: c })}
                        />
                    </Row>
                    <Row title="Language" note="Platform language">
                        <label htmlFor="language" className="sr-only">
                            Language
                        </label>
                        <select
                            id="language"
                            value={settings.language}
                            onChange={(e) => updateSettings({ language: e.target.value })}
                            className="h-11 cursor-pointer rounded-[10px] border border-line-strong bg-card px-3 text-sm text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                        >
                            {LANGUAGES.map((lang) => (
                                <option key={lang}>{lang}</option>
                            ))}
                        </select>
                    </Row>
                </section>

                <section aria-labelledby="notify-title" className="ledger-card p-6">
                    <h2 id="notify-title" className="mb-4 font-display text-lg font-semibold">
                        Notifications
                    </h2>
                    <Row title="Liquidation risk" note="Alert when Health Factor drops below 1.5">
                        <Switch
                            label="Liquidation risk alerts"
                            checked={notifications.liquidation}
                            onChange={() => setNotifications((n) => ({ ...n, liquidation: !n.liquidation }))}
                        />
                    </Row>
                    <Row title="APY spikes" note="Alert when Supply APY exceeds 10%">
                        <Switch
                            label="APY spike alerts"
                            checked={notifications.apySpikes}
                            onChange={() => setNotifications((n) => ({ ...n, apySpikes: !n.apySpikes }))}
                        />
                    </Row>
                </section>
            </div>
        </PageShell>
    );
}

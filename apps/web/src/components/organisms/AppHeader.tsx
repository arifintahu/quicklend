'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Settings } from 'lucide-react';
import { RunwayMark } from '@/components/atoms/RunwayMark';
import { useSettings, type ViewMode } from '@/contexts/SettingsContext';
import { useWallet } from '@/hooks/useWallet';
import { appChain } from '@/lib/wagmi';
import { cn } from '@/lib/utils';

const NAV = [
    { label: 'Dashboard', href: '/' },
    { label: 'Markets', href: '/markets' },
    { label: 'Portfolio', href: '/portfolio' },
    { label: 'History', href: '/history' },
];

const MODES: { value: ViewMode; label: string }[] = [
    { value: 'simple', label: 'Simple' },
    { value: 'pro', label: 'Pro' },
];

/** Top bar of the redesigned (light) pages: brand, navigation, Simple/Pro switch and wallet. */
export const AppHeader: React.FC = () => {
    const pathname = usePathname();
    const { settings, updateSettings } = useSettings();
    const { isConnected, displayAddress, chain, openConnectModal, openAccountModal } = useWallet();
    const wrongNetwork = isConnected && chain?.id !== appChain.id;

    return (
        <header className="border-b border-line">
            <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-8 gap-y-3 px-4 py-3 md:px-6">
                <Link href="/" className="flex items-center gap-2.5 font-display text-xl font-bold text-ink">
                    <RunwayMark />
                    QuickLend
                </Link>

                <nav aria-label="Main" className="hidden flex-1 gap-1 md:flex">
                    {NAV.map(({ label, href }) => {
                        const active = pathname === href;
                        return (
                            <Link
                                key={href}
                                href={href}
                                aria-current={active ? 'page' : undefined}
                                className={cn(
                                    'rounded-lg px-3.5 py-2.5 text-[15px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                    active ? 'bg-raised font-semibold text-ink' : 'font-medium text-ink-muted hover:text-ink'
                                )}
                            >
                                {label}
                            </Link>
                        );
                    })}
                </nav>

                <div className="ml-auto flex flex-wrap items-center gap-3">
                    <div role="group" aria-label="View mode" className="flex rounded-[10px] border border-line bg-card p-[3px]">
                        {MODES.map(({ value, label }) => {
                            const active = settings.viewMode === value;
                            return (
                                <button
                                    key={value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => updateSettings({ viewMode: value })}
                                    className={cn(
                                        'min-h-[38px] cursor-pointer rounded-lg px-4 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
                                        active ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                                    )}
                                >
                                    {label}
                                </button>
                            );
                        })}
                    </div>

                    <span className={cn('hidden items-center gap-2 text-sm sm:inline-flex', wrongNetwork ? 'text-risk' : 'text-ink-muted')}>
                        <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', wrongNetwork ? 'bg-risk' : 'bg-earn')} />
                        {wrongNetwork ? 'Wrong network' : appChain.name}
                    </span>

                    <Link
                        href="/settings"
                        aria-label="Settings"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-line text-ink-muted hover:border-ink hover:text-ink focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink"
                    >
                        <Settings size={18} aria-hidden="true" />
                    </Link>

                    {isConnected ? (
                        <button type="button" className="btn-ledger font-data" onClick={openAccountModal}>
                            {displayAddress}
                        </button>
                    ) : (
                        <button type="button" className="btn-ledger btn-ledger-primary" onClick={openConnectModal}>
                            Connect wallet
                        </button>
                    )}
                </div>
            </div>
        </header>
    );
};

'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Settings } from 'lucide-react';
import { RunwayMark } from '@/components/atoms/RunwayMark';
import { ViewModeToggle } from '@/components/molecules/ViewModeToggle';
import { WalletMenu } from '@/components/molecules/WalletMenu';
import { useWallet } from '@/hooks/useWallet';
import { appChain } from '@/lib/wagmi';
import { cn } from '@/lib/utils';

const NAV = [
    { label: 'Dashboard', href: '/' },
    { label: 'Markets', href: '/markets' },
    { label: 'Portfolio', href: '/portfolio' },
    { label: 'History', href: '/history' },
];

/**
 * Top bar: brand, navigation, Simple/Pro switch, network and wallet. On phones it keeps the brand,
 * settings and wallet (plus the network switch when needed); the page title carries Simple/Pro and
 * the bottom nav does navigation.
 */
export const AppHeader: React.FC = () => {
    const pathname = usePathname();
    const { isConnected, address, displayAddress, chain, openConnectModal, disconnect, switchToAppChain, isSwitchingChain } = useWallet();
    const wrongNetwork = isConnected && chain?.id !== appChain.id;

    return (
        <header className="border-b border-line">
            <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 md:gap-x-8 md:px-6">
                <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold text-ink md:gap-2.5 md:text-xl">
                    <RunwayMark />
                    {/* Narrow phones: the mark alone, so the header stays on one line with a wallet connected. */}
                    <span className="max-[374px]:sr-only">QuickLend</span>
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

                <div className="ml-auto flex flex-wrap items-center justify-end gap-2 md:gap-3">
                    <ViewModeToggle className="hidden md:flex" />

                    {wrongNetwork ? (
                        // Shown on every width: nothing else works until the wallet is on the app's chain.
                        <button
                            type="button"
                            onClick={switchToAppChain}
                            disabled={isSwitchingChain}
                            className="btn-ledger border-risk text-risk hover:border-risk"
                        >
                            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-risk" />
                            {isSwitchingChain ? 'Switching…' : `Switch to ${appChain.name}`}
                        </button>
                    ) : (
                        <span className="hidden items-center gap-2 text-sm text-ink-muted md:inline-flex">
                            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-earn" />
                            {appChain.name}
                        </span>
                    )}

                    <Link
                        href="/settings"
                        aria-label="Settings"
                        aria-current={pathname === '/settings' ? 'page' : undefined}
                        className={cn(
                            'inline-flex h-11 w-11 items-center justify-center rounded-[10px] border focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink',
                            pathname === '/settings'
                                ? 'border-[1.5px] border-ink bg-raised text-ink'
                                : 'border-line text-ink-muted hover:border-ink hover:text-ink'
                        )}
                    >
                        <Settings size={18} aria-hidden="true" />
                    </Link>

                    {isConnected && address ? (
                        <WalletMenu address={address} displayAddress={displayAddress ?? address} onDisconnect={() => disconnect()} />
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

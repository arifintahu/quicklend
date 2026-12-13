'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, Copy, ExternalLink, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { appChain } from '@/lib/wagmi';

interface WalletMenuProps {
    address: string;
    displayAddress: string;
    onDisconnect: () => void;
}

const item =
    'flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium hover:bg-raised focus-visible:outline-3 focus-visible:outline-ink';

/**
 * The connected wallet's menu. Our own rather than RainbowKit's account modal, which is not
 * available while the wallet is on another network, so Disconnect always works.
 */
export const WalletMenu: React.FC<WalletMenuProps> = ({ address, displayAddress, onDisconnect }) => {
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const rootRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const panelId = useId();
    const explorer = appChain.blockExplorers?.default?.url;

    const close = (refocus: boolean) => {
        setOpen(false);
        setCopied(false);
        if (refocus) triggerRef.current?.focus();
    };

    useEffect(() => {
        if (!open) return;
        const onPointer = (e: PointerEvent) => {
            if (!rootRef.current?.contains(e.target as Node)) {
                setOpen(false);
                setCopied(false);
            }
        };
        document.addEventListener('pointerdown', onPointer);
        return () => document.removeEventListener('pointerdown', onPointer);
    }, [open]);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(address);
            setCopied(true);
        } catch {
            // Clipboard can be blocked (permissions, insecure context); the address stays visible in the wallet.
        }
    };

    return (
        <div ref={rootRef} className="relative" onKeyDown={(e) => e.key === 'Escape' && open && close(true)}>
            <button
                ref={triggerRef}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => (open ? close(false) : setOpen(true))}
                className="btn-ledger font-data max-md:px-3"
            >
                {displayAddress}
                <ChevronDown size={16} aria-hidden="true" className={cn('max-md:hidden', open && 'rotate-180')} />
            </button>
            {open && (
                <div
                    id={panelId}
                    className="ledger-card absolute right-0 z-50 mt-2 flex w-56 flex-col gap-0.5 p-1.5 text-ink shadow-[0_8px_24px_rgba(16,24,20,0.12)]"
                >
                    <button type="button" className={item} onClick={copy}>
                        <Copy size={16} aria-hidden="true" />
                        {copied ? 'Copied' : 'Copy address'}
                    </button>
                    {explorer && (
                        <a
                            href={`${explorer}/address/${address}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={item}
                            onClick={() => close(false)}
                        >
                            <ExternalLink size={16} aria-hidden="true" />
                            View on explorer
                        </a>
                    )}
                    <div className="my-1 border-t border-line" />
                    <button
                        type="button"
                        className={`${item} text-risk`}
                        onClick={() => {
                            onDisconnect();
                            close(true);
                        }}
                    >
                        <LogOut size={16} aria-hidden="true" />
                        Disconnect
                    </button>
                </div>
            )}
        </div>
    );
};

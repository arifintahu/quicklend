'use client';

import React from 'react';
import { useSettings, type ViewMode } from '@/contexts/SettingsContext';
import { cn } from '@/lib/utils';

const MODES: { value: ViewMode; label: string }[] = [
    { value: 'simple', label: 'Simple' },
    { value: 'pro', label: 'Pro' },
];

/** The Simple/Pro switch: in the header on wide screens, beside the page title on phones. */
export const ViewModeToggle: React.FC<{ className?: string }> = ({ className }) => {
    const { settings, updateSettings } = useSettings();
    return (
        <div role="group" aria-label="View mode" className={cn('flex shrink-0 rounded-[10px] border border-line bg-card p-[3px]', className)}>
            {MODES.map(({ value, label }) => {
                const active = settings.viewMode === value;
                return (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSettings({ viewMode: value })}
                        className={cn(
                            'min-h-[38px] cursor-pointer rounded-lg px-3.5 text-sm font-semibold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ink md:px-4',
                            active ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
                        )}
                    >
                        {label}
                    </button>
                );
            })}
        </div>
    );
};

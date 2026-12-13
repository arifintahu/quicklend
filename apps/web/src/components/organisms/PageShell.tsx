import React from 'react';
import { AppHeader } from '@/components/organisms/AppHeader';

interface PageShellProps {
    title: string;
    /** One line under the title; omit to show the title to screen readers only. */
    description?: string;
    /** Controls beside the title, e.g. search or export. */
    actions?: React.ReactNode;
    children: React.ReactNode;
    /** Rendered after <main>, e.g. modals. */
    overlays?: React.ReactNode;
}

/** Light page frame shared by the redesigned pages: header, title row and content column. */
export const PageShell: React.FC<PageShellProps> = ({ title, description, actions, children, overlays }) => (
    <div className="min-h-screen min-w-0 flex-1 bg-paper text-ink">
        <AppHeader />
        <main className="mx-auto flex max-w-[1240px] flex-col gap-8 px-4 pb-16 pt-8 md:px-6">
            {description ? (
                <div className="flex flex-wrap items-end justify-between gap-4">
                    <div className="min-w-0">
                        <h1 className="font-display text-[32px] font-semibold leading-tight">{title}</h1>
                        <p className="mt-1 max-w-[62ch] text-ink-muted">{description}</p>
                    </div>
                    {actions}
                </div>
            ) : (
                <h1 className="sr-only">{title}</h1>
            )}
            {children}
        </main>
        {overlays}
    </div>
);

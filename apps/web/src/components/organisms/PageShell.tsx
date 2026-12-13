'use client';

import React from 'react';
import { ViewModeToggle } from '@/components/molecules/ViewModeToggle';
import { AppHeader } from '@/components/organisms/AppHeader';
import { useIsMobile } from '@/hooks/useIsMobile';

interface PageShellProps {
    title: string;
    /** One line under the title; omit to show the title to screen readers only. */
    description?: string;
    /** Shorter line for phones, where the title shares its row with the Simple/Pro switch. Alone, it shows the title on phones only. */
    shortDescription?: string;
    /** Controls beside the title, e.g. search or export; on phones they go under it. */
    actions?: React.ReactNode;
    children: React.ReactNode;
    /** Rendered after <main>, e.g. modals. */
    overlays?: React.ReactNode;
    /** Phones only: leave out the Simple/Pro switch beside the title (Settings carries it itself). */
    hideModeToggle?: boolean;
}

/** Light page frame shared by the redesigned pages: header, title row and content column. */
export const PageShell: React.FC<PageShellProps> = ({ title, description, shortDescription, actions, children, overlays, hideModeToggle }) => {
    const isMobile = useIsMobile();

    let heading: React.ReactNode;
    if (isMobile) {
        // Phones: the header drops Simple/Pro, so it sits beside the title here.
        heading = (
            <>
                <div className="flex items-end justify-between gap-3">
                    {description || shortDescription ? (
                        <div className="min-w-0">
                            <h1 className="font-display text-[26px] font-semibold leading-tight">{title}</h1>
                            <p className="mt-1 text-sm text-ink-muted">{shortDescription ?? description}</p>
                        </div>
                    ) : (
                        <h1 className="sr-only">{title}</h1>
                    )}
                    {!hideModeToggle && <ViewModeToggle className="ml-auto" />}
                </div>
                {actions}
            </>
        );
    } else if (description) {
        heading = (
            <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                    <h1 className="font-display text-[32px] font-semibold leading-tight">{title}</h1>
                    <p className="mt-1 max-w-[62ch] text-ink-muted">{description}</p>
                </div>
                {actions}
            </div>
        );
    } else {
        heading = <h1 className="sr-only">{title}</h1>;
    }

    return (
        <div className="min-h-screen min-w-0 flex-1 bg-paper text-ink">
            <AppHeader />
            <main className="mx-auto flex max-w-[1240px] flex-col gap-5 px-4 pb-16 pt-5 md:gap-8 md:px-6 md:pt-8">
                {heading}
                {children}
            </main>
            {overlays}
        </div>
    );
};

'use client';

import { useSyncExternalStore } from 'react';

/** Below Tailwind's `md` breakpoint (48rem). */
const QUERY = '(max-width: 47.99rem)';

const subscribe = (onChange: () => void) => {
    const media = window.matchMedia(QUERY);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
};

/**
 * True on phone widths. Pages render a phone layout from it instead of hiding the desktop one
 * with CSS, so each control exists once. The server renders the desktop layout (false).
 */
export function useIsMobile(): boolean {
    return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}

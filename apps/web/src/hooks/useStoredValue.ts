'use client';

import { useSyncExternalStore } from 'react';

const listeners = new Map<string, Set<() => void>>();
/** Values that could not be written to localStorage (private mode, quota), kept for this page's lifetime. */
const memory = new Map<string, string>();

function read(key: string): string | null {
    if (memory.has(key)) return memory.get(key)!;
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function subscribe(key: string, onChange: () => void) {
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key)!.add(onChange);
    const onStorage = (e: StorageEvent) => {
        if (e.key === key) onChange();
    };
    window.addEventListener('storage', onStorage);
    return () => {
        listeners.get(key)!.delete(onChange);
        window.removeEventListener('storage', onStorage);
    };
}

/** Saves a value and updates every component reading it. */
export function writeStoredValue(key: string, value: string) {
    try {
        localStorage.setItem(key, value);
        memory.delete(key);
    } catch {
        memory.set(key, value);
    }
    listeners.get(key)?.forEach((notify) => notify());
}

/**
 * A localStorage value, read so that hydration matches the server: `undefined` on the server and
 * during hydration, then the stored string (or null) right after. Reading localStorage during the
 * first render instead makes the client's HTML differ from the server's.
 */
export function useStoredValue(key: string): string | null | undefined {
    return useSyncExternalStore(
        (onChange) => subscribe(key, onChange),
        () => read(key),
        () => undefined
    );
}

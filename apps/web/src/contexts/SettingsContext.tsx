'use client';

import React, { createContext, useCallback, useContext, useMemo } from 'react';
import { useStoredValue, writeStoredValue } from '@/hooks/useStoredValue';

const STORAGE_KEY = 'quicklend_settings';

export type ViewMode = 'simple' | 'pro';

interface Settings {
  /** Simple shows plain language and fewer figures; Pro shows every risk parameter. */
  viewMode: ViewMode;
}

interface SettingsContextValue {
  settings: Settings;
  updateSettings: (partial: Partial<Settings>) => void;
}

const defaultSettings: Settings = {
  viewMode: 'simple',
};

const SettingsContext = createContext<SettingsContextValue>({
  settings: defaultSettings,
  updateSettings: () => {},
});

/** Saved settings, ignoring anything invalid. Older versions also stored currency and language; they are dropped on the next save. */
function parseSettings(raw: string | null | undefined): Settings {
  if (!raw) return defaultSettings;
  try {
    const parsed = JSON.parse(raw);
    return {
      ...defaultSettings,
      ...(parsed?.viewMode === 'simple' || parsed?.viewMode === 'pro' ? { viewMode: parsed.viewMode as ViewMode } : {}),
    };
  } catch {
    return defaultSettings;
  }
}

/**
 * Settings saved in this browser. The server and the hydration render use the defaults; the saved
 * values apply right after, so the HTML always matches.
 */
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const raw = useStoredValue(STORAGE_KEY);
  const settings = useMemo(() => parseSettings(raw), [raw]);

  const updateSettings = useCallback(
    (partial: Partial<Settings>) => writeStoredValue(STORAGE_KEY, JSON.stringify({ ...settings, ...partial })),
    [settings]
  );

  const value = useMemo(() => ({ settings, updateSettings }), [settings, updateSettings]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  return useContext(SettingsContext);
}

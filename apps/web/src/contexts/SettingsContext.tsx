'use client';

import React, { createContext, useContext, useState } from 'react';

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

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('quicklend_settings');
        if (stored) {
          const parsed = JSON.parse(stored);
          // Older versions also stored currency and language; they are ignored and dropped on the next save.
          return {
            ...defaultSettings,
            ...(parsed.viewMode === 'simple' || parsed.viewMode === 'pro' ? { viewMode: parsed.viewMode as ViewMode } : {}),
          };
        }
      }
    } catch {
      // ignore parse/storage errors
    }
    return defaultSettings;
  });

  const updateSettings = (partial: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      try {
        localStorage.setItem('quicklend_settings', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}

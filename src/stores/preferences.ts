import { Appearance } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { prefsStorage, zustandStorage } from '@/lib/storage/kv';

export type ThemeMode = 'system' | 'light' | 'dark';

export type Preferences = {
  themeMode: ThemeMode;
  sounds: boolean;
  haptics: boolean;
  dataSaver: boolean;
  /** Minutes in background before the app locks; null = never (MOB-SCR-04). */
  lockAfterMinutes: number | null;
};

type Actions = {
  set: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
};

export const defaultPreferences: Preferences = {
  themeMode: 'system',
  sounds: true,
  haptics: true,
  dataSaver: false,
  lockAfterMinutes: 5,
};

/** Applies the theme choice to native UI too (tab bar, glass, system sheets follow it). */
export function applyThemeMode(mode: ThemeMode) {
  Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
}

export const usePreferences = create<Preferences & Actions>()(
  persist(
    (set) => ({
      ...defaultPreferences,
      set: (key, value) => {
        if (key === 'themeMode') applyThemeMode(value as ThemeMode);
        set({ [key]: value } as Partial<Preferences>);
      },
    }),
    {
      name: 'preferences',
      storage: createJSONStorage(() => zustandStorage(prefsStorage)),
      partialize: ({ set: _set, ...rest }) => rest,
      onRehydrateStorage: () => (state) => {
        if (state) applyThemeMode(state.themeMode);
      },
    },
  ),
);

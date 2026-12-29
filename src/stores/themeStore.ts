import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { ThemePreference } from '@/types/theme';

export const THEME_STORAGE_KEY = 'ascend.theme.preference.v1';

export const THEME_PREFERENCES: readonly ThemePreference[] = ['dark', 'light', 'system'];

export function isThemePreference(value: string | null): value is ThemePreference {
  return value !== null && (THEME_PREFERENCES as readonly string[]).includes(value);
}

interface ThemeStore {
  preference: ThemePreference;
  hasHydrated: boolean;
  setPreference: (preference: ThemePreference) => void;
  setHydratedPreference: (preference: ThemePreference) => void;
  markHydrated: () => void;
}

/**
 * Holds only the user's preference. Resolution (system -> dark/light)
 * happens in ThemeProvider via useColorScheme, so components never
 * duplicate theme logic. Persistence is a single AsyncStorage write.
 */
export const useThemeStore = create<ThemeStore>()((set) => ({
  // Dark-first branding: ASCEND's identity is a dark RPG system interface.
  preference: 'dark',
  hasHydrated: false,
  setPreference: (preference) => {
    set({ preference });
    AsyncStorage.setItem(THEME_STORAGE_KEY, preference).catch((error: unknown) => {
      console.warn('[ASCEND] Failed to persist theme preference', error);
    });
  },
  setHydratedPreference: (preference) => set({ preference }),
  markHydrated: () => set({ hasHydrated: true }),
}));

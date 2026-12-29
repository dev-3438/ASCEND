import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  type ReactNode,
} from 'react';
import { useColorScheme } from 'react-native';
import { useThemeStore, THEME_STORAGE_KEY, isThemePreference } from '@/stores/themeStore';
import type { AppTheme, ResolvedThemeScheme, ThemePreference } from '@/types/theme';
import { colorsByScheme, pathColorsByScheme } from './colors';
import { radius, spacing } from './spacing';
import { typography } from './typography';

export interface ThemeContextValue {
  theme: AppTheme;
  preference: ThemePreference;
  resolvedScheme: ResolvedThemeScheme;
  setPreference: (preference: ThemePreference) => void;
  hasHydrated: boolean;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

function buildTheme(scheme: ResolvedThemeScheme): AppTheme {
  return {
    scheme,
    isDark: scheme === 'dark',
    colors: colorsByScheme[scheme],
    typography,
    spacing,
    radius,
    pathColors: pathColorsByScheme[scheme],
    elevation: { card: scheme === 'dark' ? 0 : 2, floating: scheme === 'dark' ? 4 : 8 },
  };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const preference = useThemeStore((s) => s.preference);
  const hasHydrated = useThemeStore((s) => s.hasHydrated);
  const setPreference = useThemeStore((s) => s.setPreference);
  const setHydratedPreference = useThemeStore((s) => s.setHydratedPreference);
  const markHydrated = useThemeStore((s) => s.markHydrated);

  const systemScheme = useColorScheme();

  // Load the persisted preference once. Until this resolves the root
  // navigator keeps the native splash up, so there is no theme flash.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(THEME_STORAGE_KEY);
        if (!cancelled && isThemePreference(stored)) {
          setHydratedPreference(stored);
        }
      } catch (error) {
        console.warn('[ASCEND] Failed to load theme preference', error);
      } finally {
        if (!cancelled) markHydrated();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [markHydrated, setHydratedPreference]);

  const resolvedScheme: ResolvedThemeScheme =
    preference === 'system'
      ? systemScheme === 'light'
        ? 'light'
        : 'dark'
      : preference;

  const theme = useMemo(() => buildTheme(resolvedScheme), [resolvedScheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, preference, resolvedScheme, setPreference, hasHydrated }),
    [theme, preference, resolvedScheme, setPreference, hasHydrated],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

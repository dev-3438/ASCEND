import type { ThemeColors, PathColorTokens } from '@/theme/colors';
import type { typography } from '@/theme/typography';
import type { spacing, radius } from '@/theme/spacing';
import type { PathId } from './progression';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedThemeScheme = 'dark' | 'light';

export interface AppTheme {
  scheme: ResolvedThemeScheme;
  isDark: boolean;
  colors: ThemeColors;
  typography: typeof typography;
  spacing: typeof spacing;
  radius: typeof radius;
  /** Path colours stay hue-consistent across schemes (contrast-adjusted). */
  pathColors: Record<PathId, PathColorTokens>;
  elevation: { card: number; floating: number };
}

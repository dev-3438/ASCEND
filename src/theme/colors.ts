import type { PathId } from '@/types/progression';
import type { ResolvedThemeScheme } from '@/types/theme';

export interface ThemeColors {
  background: string;
  /** Secondary page background (between background and surface). */
  backgroundSecondary: string;
  surface: string;
  surfaceSecondary: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primarySoft: string;
  onPrimary: string;
  accentCyan: string;
  accentCyanSoft: string;
  success: string;
  successSoft: string;
  purple: string;
  purpleSoft: string;
  gold: string;
  goldSoft: string;
  danger: string;
  dangerSoft: string;
  tabBarBackground: string;
  /** Edge-glow reference colour for highlighted System elements. */
  glow: string;
  /** Technical grid line colour (always used at low alpha). */
  gridLine: string;
  /** Modal/celebration scrim. */
  overlay: string;
}

export interface PathColorTokens {
  /** Main hue — bars, icons, accents. */
  main: string;
  /** Translucent wash for icon chips / badges (8-digit hex alpha). */
  soft: string;
  /** Readable text tint on the scheme background. */
  text: string;
}

/**
 * ASCEND System palette — deep-space navy surfaces, electric blue primary,
 * cyan highlights. Glow is reserved for Level/Rank marks and System frames.
 */
export const darkColors: ThemeColors = {
  background: '#050814',
  backgroundSecondary: '#090F20',
  surface: '#101A30',
  surfaceSecondary: '#090F20',
  surfaceElevated: '#17243D',
  border: '#29466D',
  borderStrong: '#3B6EA5',
  textPrimary: '#F1F5FF',
  textSecondary: '#91A4C2',
  textMuted: '#647B9C',
  primary: '#3B82F6',
  primarySoft: '#3B82F61F',
  onPrimary: '#FFFFFF',
  accentCyan: '#22D3EE',
  accentCyanSoft: '#22D3EE1A',
  success: '#34D399',
  successSoft: '#34D3991C',
  purple: '#A78BFA',
  purpleSoft: '#A78BFA1F',
  gold: '#EAB308',
  goldSoft: '#EAB3081F',
  danger: '#FF7A7A',
  dangerSoft: '#FF7A7A1C',
  tabBarBackground: '#070C1A',
  glow: '#3B82F6',
  gridLine: '#3B82F6',
  overlay: 'rgba(3, 6, 16, 0.74)',
};

/**
 * Premium light System interface: soft blue-white surfaces, slate text,
 * technical blue borders, restrained cyan — same structure, not an inversion.
 */
export const lightColors: ThemeColors = {
  background: '#EDF2F9',
  backgroundSecondary: '#F7FAFF',
  surface: '#FFFFFF',
  surfaceSecondary: '#E9F0F9',
  surfaceElevated: '#FFFFFF',
  border: '#C7D8EE',
  borderStrong: '#9DBBDF',
  textPrimary: '#14263F',
  textSecondary: '#52677F',
  textMuted: '#8CA2BC',
  primary: '#2563EB',
  primarySoft: '#2563EB14',
  onPrimary: '#FFFFFF',
  accentCyan: '#0891B2',
  accentCyanSoft: '#0891B214',
  success: '#0E9F6E',
  successSoft: '#0E9F6E14',
  purple: '#7C3AED',
  purpleSoft: '#7C3AED14',
  gold: '#A16207',
  goldSoft: '#EAB30824',
  danger: '#C2403A',
  dangerSoft: '#C2403A12',
  tabBarBackground: '#FFFFFF',
  glow: '#3B82F6',
  gridLine: '#2563EB',
  overlay: 'rgba(20, 38, 63, 0.38)',
};

export const colorsByScheme: Record<ResolvedThemeScheme, ThemeColors> = {
  dark: darkColors,
  light: lightColors,
};

/**
 * Canonical path hues: Academics electric blue, DSA emerald, GATE violet,
 * Achievements gold — in both schemes (light variants darkened for contrast).
 */
export const pathColorsByScheme: Record<
  ResolvedThemeScheme,
  Record<PathId, PathColorTokens>
> = {
  dark: {
    academics: { main: '#3B82F6', soft: '#3B82F61F', text: '#82B4FF' },
    dsa: { main: '#34D399', soft: '#34D3991C', text: '#6EE7B7' },
    gate: { main: '#A78BFA', soft: '#A78BFA1F', text: '#C4B5FD' },
    achievements: { main: '#EAB308', soft: '#EAB3081F', text: '#FACC15' },
  },
  light: {
    academics: { main: '#2563EB', soft: '#2563EB14', text: '#2563EB' },
    dsa: { main: '#0E9F6E', soft: '#0E9F6E14', text: '#0E9F6E' },
    gate: { main: '#7C3AED', soft: '#7C3AED14', text: '#7C3AED' },
    achievements: { main: '#A16207', soft: '#EAB30824', text: '#854D0E' },
  },
};

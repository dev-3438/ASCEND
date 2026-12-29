import { Platform } from 'react-native';

const MONO_FONT = Platform.select({ ios: 'ui-monospace', android: 'monospace', default: 'monospace' });

/**
 * Type scale. Uses the platform system font (Roboto on Android) with
 * weight contrast instead of bundled font files — lighter, native, and
 * avoids a font-loading gate on the splash screen. A display font can be
 * introduced later behind this single module.
 */
export const typography = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '800' as const, letterSpacing: 0 },
  titleLarge: { fontSize: 27, lineHeight: 34, fontWeight: '700' as const, letterSpacing: 0 },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: 0 },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: '600' as const, letterSpacing: 0 },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' as const, letterSpacing: 0 },
  bodySmall: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const, letterSpacing: 0 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' as const, letterSpacing: 0 },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '500' as const, letterSpacing: 0 },
  overline: { fontSize: 11, lineHeight: 15, fontWeight: '700' as const, letterSpacing: 1.6 },
  /** System-terminal voice: status lines, XP values, technical labels. */
  mono: { fontFamily: MONO_FONT, fontSize: 13, lineHeight: 18, fontWeight: '600' as const, letterSpacing: 0.4 },
  monoSmall: { fontFamily: MONO_FONT, fontSize: 11, lineHeight: 15, fontWeight: '600' as const, letterSpacing: 0.8 },
  monoLarge: { fontFamily: MONO_FONT, fontSize: 17, lineHeight: 23, fontWeight: '700' as const, letterSpacing: 0.4 },
} as const;

export type TypographyVariant = keyof typeof typography;

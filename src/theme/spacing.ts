export const spacing = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

export const layout = {
  screenPadding: 20,
  /** Centres content on tablets / web preview; phones use full width. */
  maxContentWidth: 640,
  tabBarHeight: 74,
} as const;

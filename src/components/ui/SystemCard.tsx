import { useMemo, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { CornerBrackets } from '@/components/system/SystemUI';

interface SystemCardProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  /** Accent colour for corner brackets / top edge. Defaults to theme border glow. */
  accent?: string;
}

/** The base System surface used across ASCEND — bracketed panel language. */
export function SystemCard({ children, style, accessibilityLabel, accent }: SystemCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const line = accent ?? theme.colors.borderStrong;
  return (
    <View style={[styles.card, style]} accessibilityLabel={accessibilityLabel}>
      <CornerBrackets color={line} size={10} />
      {accent ? <View pointerEvents="none" style={[styles.topEdge, { backgroundColor: accent }]} /> : null}
      {children}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      padding: theme.spacing.lg,
      elevation: theme.elevation.card,
      shadowColor: theme.colors.glow,
      shadowOpacity: theme.isDark ? 0.08 : 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 2 },
    },
    topEdge: {
      position: 'absolute',
      top: 0,
      left: theme.spacing.lg,
      right: theme.spacing.lg,
      height: 2,
      opacity: 0.8,
    },
  });
}

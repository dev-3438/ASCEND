import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

interface LoadingIndicatorProps {
  label?: string;
  size?: 'small' | 'large';
}

export function LoadingIndicator({ label, size = 'small' }: LoadingIndicatorProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.container} accessibilityLabel={label ?? 'Loading'}>
      <ActivityIndicator size={size} color={theme.colors.primary} />
      {label ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    container: { alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm },
    label: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
  });
}

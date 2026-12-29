import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { DEMO_NOTICE } from '@/constants/app';
import { AppIcon } from '@/components/system/AppIcon';

/** Makes Phase 1 placeholder data impossible to mistake for real progress. */
export function DemoNotice() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.wrap} accessibilityLabel={DEMO_NOTICE}>
      <AppIcon name="info" size={16} color={theme.colors.accentCyan} />
      <Text style={styles.text}>{DEMO_NOTICE}</Text>
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: theme.spacing.sm,
      backgroundColor: theme.colors.accentCyanSoft,
      borderWidth: 1,
      borderColor: theme.colors.border,
      borderRadius: theme.radius.sm,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      marginBottom: theme.spacing.lg,
    },
    text: { ...theme.typography.monoSmall, color: theme.colors.textSecondary, flex: 1, lineHeight: 16 },
  });
}

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppIcon } from '@/components/system/AppIcon';

interface PlayerLevelBadgeProps {
  level: number;
  /** Main accent hex. Defaults to theme primary. */
  accent?: string;
  label?: string;
}

export function PlayerLevelBadge({ level, accent, label }: PlayerLevelBadgeProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme, accent), [theme, accent]);
  const tint = accent ?? theme.colors.primary;
  return (
    <View style={styles.badge} accessibilityLabel={label ?? `Level ${level}`}>
      <AppIcon name="zap" size={12} color={tint} strokeWidth={2} />
      <Text style={[styles.text, { color: tint }]}>LV {level}</Text>
    </View>
  );
}

function createStyles(theme: AppTheme, accent?: string) {
  return StyleSheet.create({
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      alignSelf: 'flex-start',
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: 4,
      borderRadius: theme.radius.xs,
      backgroundColor: accent ? `${accent}22` : theme.colors.primarySoft,
      borderWidth: 1,
      borderColor: accent ? `${accent}44` : theme.colors.primarySoft,
    },
    text: { ...theme.typography.monoSmall, fontWeight: '700' },
  });
}

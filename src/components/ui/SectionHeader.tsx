import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onActionPress?: () => void;
}

export function SectionHeader({ title, subtitle, actionLabel, onActionPress }: SectionHeaderProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.row}>
      <View style={styles.accentBar} />
      <View style={styles.texts}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {actionLabel ? (
        <Pressable
          onPress={onActionPress}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          hitSlop={8}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginBottom: theme.spacing.md,
      gap: theme.spacing.md,
    },
    accentBar: { width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: theme.colors.accentCyan },
    texts: { flex: 1 },
    title: { ...theme.typography.heading, letterSpacing: 0.4, color: theme.colors.textPrimary },
    subtitle: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    action: { paddingVertical: 4 },
    pressed: { opacity: 0.6 },
    actionText: { ...theme.typography.monoSmall, fontSize: 12, color: theme.colors.primary },
  });
}

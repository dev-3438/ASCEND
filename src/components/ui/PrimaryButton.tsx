import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

interface PrimaryButtonProps {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}

export function PrimaryButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  accessibilityLabel,
}: PrimaryButtonProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const isDisabled = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      accessibilityLabel={accessibilityLabel ?? title}
      style={({ pressed }) => [
        styles.button,
        isDisabled && styles.disabled,
        pressed && !isDisabled && styles.pressed,
      ]}
    >
      <Text style={styles.label}>{title}</Text>
      {loading ? (
        <ActivityIndicator size="small" color={theme.colors.onPrimary} style={styles.spinner} />
      ) : null}
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    button: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.colors.primary,
      borderColor: theme.colors.accentCyan,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      minHeight: 52,
      paddingHorizontal: theme.spacing.xl,
      elevation: theme.isDark ? 3 : 1,
      shadowColor: theme.colors.glow,
      shadowOpacity: theme.isDark ? 0.45 : 0.12,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 0 },
    },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.82 },
    label: { ...theme.typography.label, fontSize: 15, letterSpacing: 0.6, color: theme.colors.onPrimary },
    spinner: { marginLeft: theme.spacing.sm },
  });
}

import { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

interface SecondaryButtonProps {
  title: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}

export function SecondaryButton({
  title,
  onPress,
  disabled = false,
  loading = false,
  accessibilityLabel,
}: SecondaryButtonProps) {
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
        <ActivityIndicator size="small" color={theme.colors.primary} style={styles.spinner} />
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
      backgroundColor: theme.colors.surfaceSecondary,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      minHeight: 52,
      paddingHorizontal: theme.spacing.xl,
    },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.75 },
    label: { ...theme.typography.label, fontSize: 15, letterSpacing: 0.5, color: theme.colors.textPrimary },
    spinner: { marginLeft: theme.spacing.sm },
  });
}

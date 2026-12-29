import { useMemo } from 'react';
import { StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

interface FormFieldProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  error?: string;
  hint?: string;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  accessibilityLabel?: string;
}

export function FormField({
  label,
  value,
  onChangeText,
  error,
  hint,
  placeholder,
  keyboardType,
  multiline = false,
  accessibilityLabel,
}: FormFieldProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={theme.colors.textMuted}
        keyboardType={keyboardType}
        multiline={multiline}
        autoCapitalize="sentences"
        autoCorrect={false}
        accessibilityLabel={accessibilityLabel ?? label}
        style={[styles.input, error ? styles.inputError : null, multiline && styles.inputMultiline]}
      />
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    wrap: { marginBottom: theme.spacing.lg },
    label: { ...theme.typography.monoSmall, fontSize: 12, color: theme.colors.textSecondary, marginBottom: theme.spacing.sm },
    input: {
      backgroundColor: theme.colors.surfaceSecondary,
      borderColor: theme.colors.borderStrong,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      ...theme.typography.body,
      color: theme.colors.textPrimary,
    },
    inputMultiline: { minHeight: 88, textAlignVertical: 'top' },
    inputError: { borderColor: theme.colors.danger },
    hint: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.sm },
    error: { ...theme.typography.bodySmall, color: theme.colors.danger, marginTop: theme.spacing.sm },
  });
}

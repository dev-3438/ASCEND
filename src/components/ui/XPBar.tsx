import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { formatNumber, getProgressRatio, getRemainingXp } from '@/utils/progress';
import { ProgressBar } from './ProgressBar';

interface XPBarProps {
  xp: number;
  xpToNextLevel: number;
  color?: string;
  /** e.g. "Global XP" or a path title. */
  label?: string;
  compact?: boolean;
}

export function XPBar({ xp, xpToNextLevel, color, label, compact = false }: XPBarProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const remaining = getRemainingXp(xp, xpToNextLevel);

  return (
    <View>
      {!compact ? (
        <View style={styles.row}>
          <Text style={styles.label}>{label ?? 'XP'}</Text>
          <Text style={styles.values}>
            {formatNumber(xp)} / {formatNumber(xpToNextLevel)} XP
          </Text>
        </View>
      ) : null}
      <ProgressBar
        progress={getProgressRatio(xp, xpToNextLevel)}
        color={color}
        height={compact ? 6 : 8}
        accessibilityLabel={`${label ?? 'XP'}: ${formatNumber(xp)} of ${formatNumber(
          xpToNextLevel,
        )}`}
      />
      {!compact ? (
        <Text style={styles.remaining}>{formatNumber(remaining)} XP to next level</Text>
      ) : null}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      marginBottom: theme.spacing.sm,
    },
    label: { ...theme.typography.caption, color: theme.colors.textSecondary, fontWeight: '700' },
    values: { ...theme.typography.caption, color: theme.colors.textPrimary, fontWeight: '700' },
    remaining: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: 6 },
  });
}

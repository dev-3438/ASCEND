import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

export interface BarChartPoint {
  label: string;
  value: number;
}

interface BarChartProps {
  data: readonly BarChartPoint[];
  color: string;
  /** Explicit axis maximum (e.g. 10 for SGPA, 100 for %). Auto-scaled when omitted. */
  maxValue?: number;
  formatValue?: (value: number) => string;
  accessibilityLabel: string;
}

/** Lightweight column chart built from themed Views (no chart dependency). */
export function BarChart({ data, color, maxValue, formatValue, accessibilityLabel }: BarChartProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const max = maxValue ?? Math.max(...data.map((d) => d.value), 1) * 1.15;

  return (
    <View accessibilityLabel={accessibilityLabel}>
      <View style={styles.chartRow}>
        {data.map((point, index) => {
          const ratio = Math.max(Math.min(point.value / max, 1), 0.04);
          return (
            <View key={`${point.label}-${index}`} style={styles.column}>
              <Text style={styles.value} numberOfLines={1}>
                {formatValue ? formatValue(point.value) : point.value}
              </Text>
              <View style={styles.barArea}>
                <View style={[styles.bar, { height: `${ratio * 100}%`, backgroundColor: color }]} />
              </View>
              <Text style={styles.label} numberOfLines={2}>
                {point.label}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={styles.baseline} />
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    chartRow: { flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.sm, minHeight: 168 },
    column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
    value: { ...theme.typography.caption, color: theme.colors.textPrimary, fontWeight: '700', marginBottom: theme.spacing.sm },
    barArea: { width: '100%', height: 110, justifyContent: 'flex-end', alignItems: 'center' },
    bar: { width: 26, borderTopLeftRadius: 6, borderTopRightRadius: 6, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
    label: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.sm,
      textAlign: 'center',
      minHeight: 30,
    },
    baseline: { height: 1, backgroundColor: theme.colors.border, marginTop: -30 },
  });
}

import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PATH_META } from '@/constants/paths';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { ActivityHistoryItem } from '@/types/activity';
import { formatDateTime, formatRelativeTime } from '@/utils/dates';
import { formatNumber } from '@/utils/progress';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';

interface ActivityRowProps {
  item: ActivityHistoryItem;
  onReverse?: (item: ActivityHistoryItem) => void;
}

export function ActivityRow({ item, onReverse }: ActivityRowProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const colors = theme.pathColors[item.path];
  const amountLabel = item.amount >= 0 ? `+${formatNumber(item.amount)} XP` : `${formatNumber(item.amount)} XP`;
  const amountColor = item.isReversal
    ? theme.colors.danger
    : item.type === 'adjustment'
      ? theme.colors.primary
      : theme.colors.success;

  return (
    <SystemCard
      style={styles.card}
      accent={colors.main}
      accessibilityLabel={`${item.title}, ${PATH_META[item.path].title}, ${amountLabel}, ${formatDateTime(item.createdAt)}`}
    >
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: colors.soft }]}>
          <AppIcon name={PATH_ICONS[item.path]} size={20} color={colors.main} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {PATH_META[item.path].title} · {formatRelativeTime(item.createdAt)}
          </Text>
          <Text style={styles.date} numberOfLines={1}>
            {formatDateTime(item.createdAt)}
          </Text>
        </View>
        <View style={styles.right}>
          <Text style={[styles.amount, { color: amountColor }]}>{amountLabel}</Text>
          {item.canReverse && onReverse ? (
            <Pressable
              onPress={() => onReverse(item)}
              accessibilityRole="button"
              accessibilityLabel={`Reverse XP for ${item.title}`}
              hitSlop={8}
              style={({ pressed }) => [styles.reverseBtn, pressed && styles.pressed]}
            >
              <Text style={styles.reverseText}>Reverse</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </SystemCard>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.md },
    row: { flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    title: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    meta: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    date: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textMuted, marginTop: 2 },
    right: { alignItems: 'flex-end', gap: 6 },
    amount: { ...theme.typography.mono, fontSize: 13, fontWeight: '700' },
    reverseBtn: {
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: 4,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSecondary,
    },
    pressed: { opacity: 0.7 },
    reverseText: { ...theme.typography.caption, color: theme.colors.danger, fontWeight: '700' },
  });
}

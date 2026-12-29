import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { AppNotification, NotificationCategory } from '@/types/gamification';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { formatRelativeTime } from '@/utils/dates';

export const NOTIFICATION_CATEGORY_LABELS: Record<NotificationCategory, string> = {
  xp: 'XP', quest: 'Quests', achievement: 'Achievements', level: 'Level & Rank', streak: 'Streaks', milestone: 'Milestones', system: 'System',
};

export function notificationIcon(type: AppNotification['type']): AppIconName {
  switch (type) {
    case 'xp-earned': return 'zap';
    case 'quest-completed': return 'target';
    case 'quest-expired': return 'clock';
    case 'achievement-unlocked': return 'trophy';
    case 'level-up': return 'zap';
    case 'rank-up': return 'medal';
    case 'streak-milestone': return 'zap';
    case 'milestone-unlocked': return 'medal';
    default: return 'info';
  }
}

export function notificationColor(theme: AppTheme, n: AppNotification): string {
  if (n.relatedPath) return theme.pathColors[n.relatedPath].main;
  switch (n.category) {
    case 'xp': return theme.colors.success;
    case 'quest': return theme.colors.primary;
    case 'achievement': return theme.colors.gold;
    case 'level': return theme.colors.accentCyan;
    case 'streak': return theme.colors.gold;
    case 'milestone': return theme.colors.purple;
    default: return theme.colors.primary;
  }
}

interface Props {
  notification: AppNotification;
  onPress?: (n: AppNotification) => void;
  onDelete?: (id: string) => void;
}

export function NotificationPanelRow({ notification, onPress, onDelete }: Props) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tint = notificationColor(theme, notification);
  return (
    <Pressable
      onPress={() => onPress?.(notification)}
      accessibilityRole="button"
      accessibilityLabel={`${notification.title}. ${notification.description}${notification.read ? '' : '. Unread'}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <SystemCard style={styles.card} accent={tint}>
        <View style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: `${tint}1F` }]}>
            <AppIcon name={notificationIcon(notification.type)} size={18} color={tint} />
          </View>
          <View style={styles.texts}>
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={1}>{notification.title}</Text>
              {!notification.read ? <View style={[styles.unreadDot, { backgroundColor: tint }]} /> : null}
            </View>
            <Text style={styles.description} numberOfLines={2}>{notification.description}</Text>
            <Text style={styles.meta}>{`${NOTIFICATION_CATEGORY_LABELS[notification.category]} · ${formatRelativeTime(notification.createdAt)}`}</Text>
          </View>
          {onDelete ? (
            <Pressable
              onPress={() => onDelete(notification.id)}
              accessibilityRole="button"
              accessibilityLabel={`Delete notification: ${notification.title}`}
              hitSlop={8}
              style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
            >
              <AppIcon name="clock" size={14} color={theme.colors.textMuted} />
              <Text style={styles.deleteText}>Delete</Text>
            </Pressable>
          ) : null}
        </View>
      </SystemCard>
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.md },
    pressed: { opacity: 0.85 },
    row: { flexDirection: 'row', gap: theme.spacing.md, alignItems: 'flex-start' },
    iconWrap: { width: 38, height: 38, borderRadius: theme.radius.xs, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
    texts: { flex: 1 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
    title: { ...theme.typography.label, fontSize: 14, color: theme.colors.textPrimary, flexShrink: 1 },
    unreadDot: { width: 8, height: 8, borderRadius: 4 },
    description: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 3, lineHeight: 17 },
    meta: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textMuted, marginTop: 5 },
    deleteBtn: { alignItems: 'center', gap: 2, paddingVertical: 4 },
    deleteText: { ...theme.typography.monoSmall, fontSize: 9, color: theme.colors.textMuted },
  });
}

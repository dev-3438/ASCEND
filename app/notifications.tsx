import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { AppNotification, NotificationCategory } from '@/types/gamification';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { NotificationPanelRow, NOTIFICATION_CATEGORY_LABELS } from '@/features/gamification/components/NotificationPanels';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { AppIcon } from '@/components/system/AppIcon';

type Filter = 'all' | NotificationCategory;
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  ...(Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map((c) => ({ value: c as Filter, label: NOTIFICATION_CATEGORY_LABELS[c] })),
];

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const notifications = useNotificationsStore((s) => s.notifications);
  const hydrated = useNotificationsStore((s) => s.hasHydrated);
  const markRead = useNotificationsStore((s) => s.markRead);
  const markAllRead = useNotificationsStore((s) => s.markAllRead);
  const deleteNotification = useNotificationsStore((s) => s.deleteNotification);
  const [filter, setFilter] = useState<Filter>('all');

  const visible = useMemo(
    () => notifications.filter((n) => filter === 'all' || n.category === filter),
    [notifications, filter],
  );
  const unread = notifications.filter((n) => !n.read).length;

  const handlePress = (n: AppNotification) => {
    markRead(n.id);
    if (n.route) router.push(n.route as never);
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Notifications" subtitle={unread > 0 ? `${unread} unread · stored only on this device` : 'All caught up · stored only on this device'} showBack />
      <OptionChips options={FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Notification category filter" />
      {unread > 0 ? (
        <View style={styles.markAllRow}>
          <SecondaryButton title="Mark all read" onPress={markAllRead} accessibilityLabel="Mark all notifications read" />
        </View>
      ) : null}

      {!hydrated ? (
        <View style={styles.loadingWrap}><LoadingIndicator label="Loading notifications…" size="large" /></View>
      ) : visible.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title={`${visible.length} notification${visible.length === 1 ? '' : 's'}`} subtitle="Tap to open related content" />
          <View style={styles.stack}>
            {visible.map((n) => (
              <NotificationPanelRow key={n.id} notification={n} onPress={handlePress} onDelete={deleteNotification} />
            ))}
          </View>
        </View>
      ) : (
        <EmptyState
          icon={<AppIcon name="bell" size={26} color={theme.colors.primary} />}
          title="No notifications here"
          message="Quest completions, achievement unlocks, level changes and streak milestones will appear here. Nothing is invented — only real System events."
        />
      )}
      <Text style={styles.footnote}>In-app notifications only — ASCEND has no push infrastructure and never claims otherwise.</Text>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    markAllRow: { marginBottom: theme.spacing.lg },
    loadingWrap: { paddingVertical: theme.spacing.huge },
    section: { marginTop: theme.spacing.sm },
    stack: { gap: theme.spacing.md },
    footnote: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.xl, textAlign: 'center' },
  });
}

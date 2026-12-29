import { useEffect, useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { APP_TAGLINE } from '@/constants/app';
import { useProgressionStore } from '@/stores/progressionStore';
import {
  getEnabledPathIds,
  selectRecentActivities,
  toActivityHistoryItem,
  toPathViewModel,
} from '@/services/playerSelectors';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { DemoNotice } from '@/components/ui/DemoNotice';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { AscendEmblem } from '@/components/system/AscendEmblem';
import { AppIcon } from '@/components/system/AppIcon';
import { PathCard } from '@/components/cards/PathCard';
import { PlayerStatusCard } from '@/features/player/components/PlayerStatusCard';
import { ActivityOverviewCard } from '@/features/player/components/ActivityOverviewCard';
import { NextMilestoneCard } from '@/features/player/components/NextMilestoneCard';
import { ActivityRow } from '@/features/progression/components/ActivityRow';
import { useRealPathStats } from '@/features/shared/useModuleDashboard';
import { useQuestsStore } from '@/stores/questsStore';
import { useGamificationStore } from '@/stores/gamificationStore';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { ensureQuestsGenerated } from '@/services/gamificationOrchestrator';
import { MILESTONE_DEFINITIONS } from '@/constants/gamification';
import { SystemCard } from '@/components/ui/SystemCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { toDateKey } from '@/utils/dates';

function AnimatedSection({ index, children }: { index: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(380).delay(index * 80)}
      style={stylesEntrance}
    >
      {children}
    </Animated.View>
  );
}

const stylesEntrance = { width: '100%' as const };

export default function HomeScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const player = useProgressionStore((s) => s.player);
  const transactions = useProgressionStore((s) => s.transactions);

  const pathStats = useRealPathStats();
  const quests = useQuestsStore((s) => s.quests);
  const questsHydrated = useQuestsStore((s) => s.hasHydrated);
  const gamificationHydrated = useGamificationStore((s) => s.hasHydrated);
  const milestoneUnlocks = useGamificationStore((s) => s.milestoneUnlocks);
  const unreadNotifications = useNotificationsStore((s) => s.notifications.filter((n) => !n.read).length);

  useEffect(() => {
    if (questsHydrated && gamificationHydrated) ensureQuestsGenerated();
  }, [questsHydrated, gamificationHydrated]);

  const todayKey = toDateKey(new Date());
  const dailyQuests = quests.filter((q) => q.category === 'daily' && (q.generationKey?.includes(todayKey) ?? false));
  const claimableCount = dailyQuests.filter((q) => q.status === 'COMPLETED').length;
  const unlockedMilestoneIds = new Set(milestoneUnlocks.map((m) => m.milestoneId));
  const upcomingMilestones = MILESTONE_DEFINITIONS.filter((m) => !unlockedMilestoneIds.has(m.id)).slice(0, 2);
  const enabledPathIds = getEnabledPathIds(player);
  const recentActivities = selectRecentActivities(transactions, 5);

  return (
    <AppScreen scroll>
      <AppHeader
        title="ASCEND"
        subtitle={APP_TAGLINE}
        rightAction={
          <View style={styles.headerRight}>
            <Pressable
              onPress={() => router.push('/notifications')}
              accessibilityRole="button"
              accessibilityLabel={`Notifications${unreadNotifications > 0 ? `, ${unreadNotifications} unread` : ''}`}
              hitSlop={6}
              style={({ pressed }) => [styles.bellBtn, pressed && styles.avatarPressed]}
            >
              <AppIcon name="bell" size={20} color={theme.colors.primary} />
              {unreadNotifications > 0 ? (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>{unreadNotifications > 9 ? '9+' : unreadNotifications}</Text>
                </View>
              ) : null}
            </Pressable>
            <AscendEmblem size={34} />
            <Pressable
              onPress={() => router.push('/(tabs)/profile')}
              accessibilityRole="button"
              accessibilityLabel="Open profile"
              hitSlop={6}
              style={({ pressed }) => [pressed && styles.avatarPressed]}
            >
              <PlayerAvatar avatarId={player.avatarId} displayName={player.username} size={40} />
            </Pressable>
          </View>
        }
      />

      <DemoNotice />

      <AnimatedSection index={0}>
        <PlayerStatusCard player={player} />
      </AnimatedSection>

      <AnimatedSection index={1}>
        <View style={styles.sectionSm}>
          <NextMilestoneCard player={player} />
        </View>
      </AnimatedSection>

      <AnimatedSection index={2}>
        <View style={styles.sectionSm}>
          <ActivityOverviewCard player={player} />
        </View>
      </AnimatedSection>

      <AnimatedSection index={3}>
        <View style={styles.sectionSm}>
          <SectionHeader
            title="Daily Quests"
            subtitle={claimableCount > 0 ? `${claimableCount} ready to claim` : 'Generated for your enabled paths'}
            actionLabel="Quest board"
            onActionPress={() => router.push('/(tabs)/quests')}
          />
          <SystemCard accent={theme.colors.primary}>
            {dailyQuests.length > 0 ? (
              <View style={styles.dailyStack}>
                {dailyQuests.map((q) => (
                  <Pressable
                    key={q.id}
                    onPress={() => router.push(`/quests/${q.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${q.title}, ${q.current} of ${q.target}, ${q.status}`}
                    style={({ pressed }) => [pressed && styles.dailyPressed]}
                  >
                    <View style={styles.dailyRow}>
                      <View style={styles.dailyTexts}>
                        <Text style={styles.dailyTitle} numberOfLines={1}>{q.title}</Text>
                        <Text style={styles.dailyMeta}>{`${q.status === 'COMPLETED' ? 'Ready to claim' : `${q.current} / ${q.target}`} · +${q.xpReward} XP`}</Text>
                      </View>
                      <View style={styles.dailyBar}>
                        <ProgressBar progress={q.target > 0 ? q.current / q.target : 0} color={q.pathId ? theme.pathColors[q.pathId].main : theme.colors.primary} height={6} />
                      </View>
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : (
              <Text style={styles.dailyEmpty}>No daily quests generated yet. They appear once per local day for your enabled paths — complete activities in Academics, DSA, GATE or Achievements and watch progress update here.</Text>
            )}
          </SystemCard>
        </View>
      </AnimatedSection>

      <AnimatedSection index={4}>
        <View style={styles.section}>
          <SectionHeader
            title="Progression Paths"
            subtitle="Enabled paths only — each levels independently"
            actionLabel="View all"
            onActionPress={() => router.push('/(tabs)/progress')}
          />
          {enabledPathIds.length > 0 ? (
            <View style={styles.grid}>
              {enabledPathIds.map((pathId) => (
                <PathCard
                  key={pathId}
                  path={toPathViewModel(player, pathId, pathStats[pathId])}
                  variant="grid"
                  onPress={() => router.push(`/path/${pathId}`)}
                />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<AppIcon name="chart" size={26} color={theme.colors.primary} />}
              title="No paths enabled"
              message="Enable at least one progression path in your profile to start earning XP."
            >
              <View style={styles.emptyAction}>
                <SecondaryButton
                  title="Open profile"
                  onPress={() => router.push('/(tabs)/profile')}
                />
              </View>
            </EmptyState>
          )}
        </View>
      </AnimatedSection>

      {upcomingMilestones.length > 0 ? (
        <AnimatedSection index={5}>
          <View style={styles.section}>
            <SectionHeader title="Upcoming Milestones" subtitle="One-time System rewards" />
            <SystemCard accent={theme.colors.purple}>
              {upcomingMilestones.map((m) => (
                <View key={m.id} style={styles.milestoneRow}>
                  <AppIcon name="medal" size={18} color={theme.colors.purple} />
                  <View style={styles.milestoneTexts}>
                    <Text style={styles.dailyTitle}>{m.name}</Text>
                    <Text style={styles.dailyMeta}>{`${m.description} · +${m.rewardXP} XP`}</Text>
                  </View>
                </View>
              ))}
            </SystemCard>
          </View>
        </AnimatedSection>
      ) : null}

      <AnimatedSection index={6}>
        <View style={styles.sectionLast}>
          <SectionHeader
            title="System Activity"
            subtitle="Latest records from your XP ledger"
            actionLabel="View history"
            onActionPress={() => router.push('/activity-history')}
          />
          {recentActivities.length > 0 ? (
            <View style={styles.stack}>
              {recentActivities.map((tx) => (
                <ActivityRow key={tx.id} item={toActivityHistoryItem(tx)} />
              ))}
            </View>
          ) : (
            <EmptyState
              icon={<AppIcon name="clock" size={26} color={theme.colors.primary} />}
              title="No activity yet"
              message="Log your first demo activity to start filling this feed."
            />
          )}
          <Text style={styles.footnote}>
            Phase 2 local demo · Log activities from History to earn XP · All progression is
            calculated by the XP engine, never typed into the UI.
          </Text>
        </View>
      </AnimatedSection>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    bellBtn: {
      width: 38, height: 38, borderRadius: theme.radius.xs, borderWidth: 1,
      borderColor: theme.colors.border, backgroundColor: theme.colors.surface,
      alignItems: 'center', justifyContent: 'center',
    },
    bellBadge: {
      position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, borderRadius: 9,
      backgroundColor: theme.colors.danger, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    },
    bellBadgeText: { ...theme.typography.monoSmall, fontSize: 9, color: theme.colors.onPrimary },
    dailyStack: { gap: theme.spacing.md },
    dailyRow: { gap: theme.spacing.sm },
    dailyTexts: { gap: 2 },
    dailyTitle: { ...theme.typography.label, fontSize: 14, color: theme.colors.textPrimary },
    dailyMeta: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    dailyBar: { flex: 1 },
    dailyPressed: { opacity: 0.75 },
    dailyEmpty: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, lineHeight: 20 },
    milestoneRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.sm },
    milestoneTexts: { flex: 1, gap: 2 },
    avatarPressed: { opacity: 0.8, transform: [{ scale: 0.94 }] },
    section: { marginTop: theme.spacing.xxxl },
    sectionSm: { marginTop: theme.spacing.md },
    sectionLast: { marginTop: theme.spacing.xxxl },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md },
    stack: { gap: theme.spacing.md },
    emptyAction: { marginTop: theme.spacing.lg, minWidth: 180 },
    footnote: {
      ...theme.typography.caption,
      color: theme.colors.textMuted,
      textAlign: 'center',
      marginTop: theme.spacing.xl,
    },
  });
}

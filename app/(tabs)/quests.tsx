import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { Quest, QuestCategory } from '@/types/gamification';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { QuestPanelCard } from '@/features/quests/components/QuestPanels';
import { AppIcon } from '@/components/system/AppIcon';
import { useQuestsStore } from '@/stores/questsStore';
import { useGamificationStore } from '@/stores/gamificationStore';
import { claimQuestReward, ensureQuestsGenerated } from '@/services/gamificationOrchestrator';

const SECTION_ORDER: readonly { category: QuestCategory; title: string; subtitle: string }[] = [
  { category: 'daily', title: 'Daily Quests', subtitle: 'Refresh at the start of your local day' },
  { category: 'weekly', title: 'Weekly Quests', subtitle: 'Monday–Sunday objectives' },
  { category: 'personal', title: 'Personal Quests', subtitle: 'Yours to create, pause and cancel' },
  { category: 'milestone', title: 'Milestone Quests', subtitle: 'Long-term System objectives' },
];

export default function QuestsScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const quests = useQuestsStore((s) => s.quests);
  const questsHydrated = useQuestsStore((s) => s.hasHydrated);
  const gamificationHydrated = useGamificationStore((s) => s.hasHydrated);

  useEffect(() => {
    if (questsHydrated && gamificationHydrated) ensureQuestsGenerated();
  }, [questsHydrated, gamificationHydrated]);

  const byCategory = useMemo(() => {
    const map = new Map<QuestCategory, Quest[]>();
    for (const q of quests) {
      const list = map.get(q.category) ?? [];
      list.push(q);
      map.set(q.category, list);
    }
    return map;
  }, [quests]);

  const history = useMemo(
    () => quests.filter((q) => q.status === 'CLAIMED' || q.status === 'EXPIRED' || q.status === 'CANCELLED'),
    [quests],
  );
  const claimable = useMemo(() => quests.filter((q) => q.status === 'COMPLETED').length, [quests]);

  const handleClaim = (quest: Quest) => {
    claimQuestReward(quest.id);
  };

  const renderQuest = (quest: Quest) => (
    <QuestPanelCard
      key={quest.id}
      quest={quest}
      onPress={() => router.push(`/quests/${quest.id}`)}
      onClaim={handleClaim}
    />
  );

  return (
    <AppScreen scroll>
      <AppHeader title="Quests" subtitle="Mission board — progress comes from real activities" />
      <View style={styles.createRow}>
        <PrimaryButton title="New personal quest" onPress={() => router.push('/quests/create')} accessibilityLabel="Create a personal quest" />
        {claimable > 0 ? <Text style={styles.claimableNote}>{claimable} reward{claimable === 1 ? '' : 's'} ready to claim</Text> : null}
      </View>

      {!questsHydrated ? (
        <View style={styles.loadingWrap}><LoadingIndicator label="Loading quest board…" size="large" /></View>
      ) : (
        <>
          {SECTION_ORDER.map((section) => {
            const items = byCategory.get(section.category) ?? [];
            const visible = items.filter((q) => q.status !== 'CLAIMED' && q.status !== 'CANCELLED' && q.status !== 'EXPIRED');
            return (
              <View key={section.category} style={styles.section}>
                <SectionHeader title={section.title} subtitle={section.subtitle} />
                {visible.length > 0 ? (
                  <View style={styles.stack}>{visible.map(renderQuest)}</View>
                ) : (
                  <EmptyState
                    icon={<AppIcon name="target" size={24} color={theme.colors.primary} />}
                    title={`No ${section.category} quests right now`}
                    message={section.category === 'personal'
                      ? 'Create a personal quest with a controlled reward tier — progress updates automatically from your recorded activities.'
                      : 'Quests for enabled paths are generated once per period. Enable a path in Profile or complete activities to see them here.'}
                  >
                    {section.category === 'personal' ? (
                      <View style={styles.emptyAction}><PrimaryButton title="Create personal quest" onPress={() => router.push('/quests/create')} /></View>
                    ) : null}
                  </EmptyState>
                )}
              </View>
            );
          })}

          <View style={styles.section}>
            <SectionHeader title="Completed & History" subtitle="Claimed, expired and cancelled quests are preserved" />
            {history.length > 0 ? (
              <View style={styles.stack}>{history.map(renderQuest)}</View>
            ) : (
              <Text style={styles.emptyNote}>Nothing here yet — claimed rewards, expirations and cancellations will be kept here as audit history.</Text>
            )}
          </View>
        </>
      )}
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    createRow: { marginBottom: theme.spacing.lg, gap: theme.spacing.sm },
    claimableNote: { ...theme.typography.monoSmall, color: theme.colors.success },
    loadingWrap: { paddingVertical: theme.spacing.huge },
    section: { marginTop: theme.spacing.xxl },
    stack: { gap: theme.spacing.md },
    emptyAction: { marginTop: theme.spacing.lg, minWidth: 220 },
    emptyNote: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
  });
}

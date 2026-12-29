import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { QuestDifficultyBadge, OBJECTIVE_LABELS } from '@/features/quests/components/QuestPanels';
import { InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';
import { useQuestsStore } from '@/stores/questsStore';
import { claimQuestReward, emitActivityEvent } from '@/services/gamificationOrchestrator';
import { formatDateTime, formatRelativeTime } from '@/utils/dates';
import { PATH_META } from '@/constants/paths';
import { createId } from '@/utils/id';

function paramId(raw: string | string[] | undefined): string | undefined {
  return (Array.isArray(raw) ? raw[0] : raw) || undefined;
}

export default function QuestDetailScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const quests = useQuestsStore((s) => s.quests);
  const hydrated = useQuestsStore((s) => s.hasHydrated);
  const pauseQuest = useQuestsStore((s) => s.pauseQuest);
  const resumeQuest = useQuestsStore((s) => s.resumeQuest);
  const cancelQuest = useQuestsStore((s) => s.cancelQuest);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  const quest = id ? quests.find((q) => q.id === id) : undefined;
  if (!quest) {
    return (
      <AppScreen scroll>
        <AppHeader title="Quest" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hydrated} icon="target" title="Quest not found" message="This quest may have been removed. Quest history is preserved in the Completed section.">
          <View style={styles.action}><PrimaryButton title="Back to quest board" onPress={() => router.replace('/(tabs)/quests')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const paused = quest.metadata?.paused === '1';
  const accent = quest.pathId ? theme.pathColors[quest.pathId].main : theme.colors.primary;
  const ratio = quest.target > 0 ? quest.current / quest.target : 0;
  const isPersonal = quest.category === 'personal';
  const canManage = isPersonal && (quest.status === 'AVAILABLE' || quest.status === 'ACTIVE');

  const handleClaim = () => {
    const result = claimQuestReward(quest.id);
    setFeedback(result.ok ? `Reward claimed! +${quest.xpReward} XP was added through the XP engine.` : result.error);
  };

  const handleLogProgress = () => {
    emitActivityEvent({
      type: 'CUSTOM_VALIDATED_OBJECTIVE',
      source: quest.pathId ?? 'system',
      sourceActivityId: createId('manual-step'),
      metadata: { kind: 'custom-validated' },
    });
    setFeedback('Progress logged. Self-validated steps only count toward this quest.');
  };

  const handleCancel = () => {
    if (!confirmingCancel) { setConfirmingCancel(true); return; }
    const result = cancelQuest(quest.id);
    setFeedback(result.ok ? 'Quest cancelled. Its history is preserved.' : result.error);
    setConfirmingCancel(false);
  };

  return (
    <AppScreen scroll>
      <AppHeader title={quest.title} subtitle={`${quest.category} quest · ${quest.status}${paused ? ' · PAUSED' : ''}`} showBack />
      <SuccessNote text={feedback} />

      <SystemCard accent={accent}>
        <View style={styles.badgeRow}>
          <QuestDifficultyBadge difficulty={quest.difficulty} />
          <Text style={styles.rewardText}>+{quest.xpReward} XP reward</Text>
        </View>
        <Text style={styles.description}>{quest.description || 'No description.'}</Text>
        <View style={styles.progressHeader}>
          <Text style={styles.progressLabel}>{OBJECTIVE_LABELS[quest.objectiveType]}</Text>
          <Text style={styles.progressValue}>{`${quest.current} / ${quest.target}`}</Text>
        </View>
        <ProgressBar progress={ratio} color={accent} height={9} accessibilityLabel={`Progress ${quest.current} of ${quest.target}`} />
        <View style={styles.infoBlock}>
          <InfoRow label="Status" value={paused ? 'Paused' : quest.status} />
          <InfoRow label="Path" value={quest.pathId ? PATH_META[quest.pathId].title : 'Any path'} />
          <InfoRow label="Difficulty" value={quest.difficulty} />
          <InfoRow label="Reward" value={quest.rewardClaimed ? `Claimed · ${quest.xpReward} XP` : `${quest.xpReward} XP on claim`} />
          <InfoRow label="Created" value={formatRelativeTime(quest.createdAt)} />
          {quest.expirationDate ? <InfoRow label="Deadline" value={formatDateTime(quest.expirationDate)} /> : null}
          {quest.completionDate ? <InfoRow label="Completed" value={formatRelativeTime(quest.completionDate)} /> : null}
          {quest.claimDate ? <InfoRow label="Claimed" value={formatRelativeTime(quest.claimDate)} /> : null}
          <InfoRow label="Activities counted" value={String(quest.contributions.length)} />
        </View>
      </SystemCard>

      <View style={styles.section}>
        <View style={styles.stack}>
          {quest.status === 'COMPLETED' ? (
            <PrimaryButton title={`Claim +${quest.xpReward} XP`} onPress={handleClaim} accessibilityLabel="Claim quest reward" />
          ) : null}
          {quest.objectiveType === 'CUSTOM_VALIDATED_OBJECTIVE' && quest.status === 'ACTIVE' && !paused ? (
            <SecondaryButton title="Log one completed step" onPress={handleLogProgress} accessibilityLabel="Log one self-validated step" />
          ) : null}
          {canManage && !paused ? (
            <SecondaryButton title="Pause quest" onPress={() => { pauseQuest(quest.id); setFeedback('Quest paused. Progress is kept; new activities will not count until you resume.'); }} accessibilityLabel="Pause quest" />
          ) : null}
          {canManage && paused ? (
            <PrimaryButton title="Resume quest" onPress={() => { resumeQuest(quest.id); setFeedback('Quest resumed.'); }} accessibilityLabel="Resume quest" />
          ) : null}
          {isPersonal && (quest.status === 'AVAILABLE' || quest.status === 'ACTIVE') ? (
            <SecondaryButton title="Edit quest" onPress={() => router.push(`/quests/edit?id=${quest.id}`)} accessibilityLabel="Edit quest" />
          ) : null}
          {canManage ? (
            <SecondaryButton title={confirmingCancel ? 'Tap again to confirm cancellation' : 'Cancel quest'} onPress={handleCancel} accessibilityLabel="Cancel quest" />
          ) : null}
        </View>
        <MutedText>
          Progress updates only from real recorded activities in the linked modules — opening screens never counts.
          {paused ? ' This quest is paused: activities are not being counted.' : ''}
        </MutedText>
      </View>

      {quest.contributions.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Counted activities" subtitle="Each source activity counted at most once" />
          <SystemCard>
            {quest.contributions.slice(-8).map((c) => (
              <InfoRow key={c.sourceActivityId} label={c.sourceActivityId} value={`+${c.amount}`} />
            ))}
          </SystemCard>
        </View>
      ) : null}
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    action: { marginTop: theme.spacing.lg, minWidth: 220 },
    badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.md },
    rewardText: { ...theme.typography.mono, fontSize: 13, fontWeight: '700', color: theme.colors.success },
    description: { ...theme.typography.body, color: theme.colors.textSecondary, lineHeight: 23 },
    progressHeader: { flexDirection: 'row', justifyContent: 'space-between', marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm },
    progressLabel: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    progressValue: { ...theme.typography.mono, fontSize: 12, color: theme.colors.textPrimary },
    infoBlock: { marginTop: theme.spacing.lg, borderTopWidth: 1, borderTopColor: theme.colors.border, paddingTop: theme.spacing.sm },
    section: { marginTop: theme.spacing.xxl, gap: theme.spacing.md },
    stack: { gap: theme.spacing.md, marginBottom: theme.spacing.md },
  });
}

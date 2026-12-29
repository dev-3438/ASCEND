import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { ObjectiveType, Quest, QuestDifficulty } from '@/types/gamification';
import { PATH_META } from '@/constants/paths';
import { SystemCard } from '@/components/ui/SystemCard';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { RarityBadge } from '@/components/system/SystemUI';
import { AppIcon } from '@/components/system/AppIcon';
import { formatRelativeTime } from '@/utils/dates';
import { formatNumber } from '@/utils/progress';

export const OBJECTIVE_LABELS: Record<ObjectiveType, string> = {
  COUNT_ACTIVITIES: 'Activity count',
  COMPLETE_STUDY_SESSIONS: 'Study sessions',
  SOLVE_DSA_PROBLEMS: 'Solve DSA problems',
  COMPLETE_SUBJECTS: 'Complete subjects',
  COMPLETE_TOPICS: 'Complete GATE topics',
  COMPLETE_LECTURES: 'Complete lectures',
  COMPLETE_DPP: 'Complete DPP sessions',
  SOLVE_PYQ: 'Attempt PYQs',
  COMPLETE_MOCK_TESTS: 'Complete mock tests',
  ADD_ACHIEVEMENTS: 'Add achievements',
  EARN_XP: 'Earn XP',
  REACH_LEVEL: 'Reach a global level',
  REACH_STREAK: 'Reach a streak',
  CUSTOM_VALIDATED_OBJECTIVE: 'Self-validated objective',
};

export function difficultyColor(theme: AppTheme, difficulty: QuestDifficulty): string {
  return difficulty === 'hard' ? theme.colors.danger : difficulty === 'medium' ? theme.colors.gold : theme.colors.success;
}

const STATUS_LABELS: Record<Quest['status'], string> = {
  LOCKED: 'LOCKED', AVAILABLE: 'AVAILABLE', ACTIVE: 'IN PROGRESS', COMPLETED: 'COMPLETE',
  CLAIMED: 'CLAIMED', EXPIRED: 'EXPIRED', CANCELLED: 'CANCELLED',
};

interface QuestPanelCardProps {
  quest: Quest;
  onPress?: () => void;
  onClaim?: (quest: Quest) => void;
}

export function QuestPanelCard({ quest, onPress, onClaim }: QuestPanelCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pathColor = quest.pathId ? theme.pathColors[quest.pathId].main : theme.colors.primary;
  const ratio = quest.target > 0 ? quest.current / quest.target : 0;
  const paused = quest.metadata?.paused === '1';
  const accent = paused ? theme.colors.textMuted : pathColor;
  const deadlineLabel = quest.expirationDate
    ? `Ends ${formatRelativeTime(quest.expirationDate)}`
    : quest.status === 'LOCKED' ? 'Milestone locked' : 'No deadline';

  const body = (
    <>
      <View style={styles.topRow}>
        <View style={[styles.iconWrap, { backgroundColor: `${pathColor}1F`, borderColor: theme.colors.border }]}>
          <AppIcon name={quest.status === 'CLAIMED' || quest.status === 'COMPLETED' ? 'check' : 'target'} size={20} color={pathColor} />
        </View>
        <View style={styles.texts}>
          <View style={styles.metaRow}>
            <Text style={[styles.category, { color: pathColor }]}>{quest.category.toUpperCase()}</Text>
            <Text style={styles.dot}>·</Text>
            <Text style={styles.status}>{paused ? 'PAUSED' : STATUS_LABELS[quest.status]}</Text>
            {quest.pathId ? (<><Text style={styles.dot}>·</Text><Text style={styles.path}>{PATH_META[quest.pathId].title}</Text></>) : null}
          </View>
          <Text style={styles.title} numberOfLines={1}>{quest.title}</Text>
          <Text style={styles.description} numberOfLines={2}>{quest.description}</Text>
        </View>
        <View style={[styles.reward, quest.status === 'CLAIMED' && styles.rewardDone]}>
          <Text style={[styles.rewardText, quest.status === 'CLAIMED' && styles.rewardTextDone]}>
            {quest.status === 'CLAIMED' ? 'CLAIMED' : `+${quest.xpReward} XP`}
          </Text>
        </View>
      </View>
      <View style={styles.progressRow}>
        <View style={styles.progressBarWrap}>
          <ProgressBar progress={ratio} color={pathColor} height={7} accessibilityLabel={`${quest.title} progress ${quest.current} of ${quest.target}`} />
        </View>
        <Text style={styles.progressLabel}>{`${formatNumber(quest.current)} / ${formatNumber(quest.target)}`}</Text>
      </View>
      <View style={styles.bottomRow}>
        <Text style={styles.meta}>{`${OBJECTIVE_LABELS[quest.objectiveType]} · ${deadlineLabel}`}</Text>
        <Text style={[styles.difficulty, { color: difficultyColor(theme, quest.difficulty) }]}>{quest.difficulty.toUpperCase()}</Text>
      </View>
      {quest.status === 'COMPLETED' && onClaim ? (
        <Pressable
          onPress={() => onClaim(quest)}
          accessibilityRole="button"
          accessibilityLabel={`Claim reward for ${quest.title}`}
          style={({ pressed }) => [styles.claimBtn, pressed && styles.pressed]}
        >
          <Text style={styles.claimText}>Claim +{quest.xpReward} XP</Text>
        </Pressable>
      ) : null}
    </>
  );

  const card = <SystemCard style={styles.card} accent={accent}>{body}</SystemCard>;
  if (!onPress) return card;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${quest.title}, ${STATUS_LABELS[quest.status]}, ${quest.current} of ${quest.target}`} style={({ pressed }) => [pressed && styles.pressed]}>
      {card}
    </Pressable>
  );
}

export function QuestDifficultyBadge({ difficulty }: { difficulty: QuestDifficulty }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const color = difficultyColor(theme, difficulty);
  return (
    <View style={[styles.diffBadge, { borderColor: color, backgroundColor: `${color}1F` }]}>
      <Text style={[styles.diffBadgeText, { color }]}>{difficulty.toUpperCase()}</Text>
    </View>
  );
}

export { RarityBadge };

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.md },
    pressed: { opacity: 0.85 },
    topRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: { width: 44, height: 44, borderRadius: theme.radius.xs, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    texts: { flex: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
    category: { ...theme.typography.monoSmall, fontSize: 10 },
    status: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textSecondary },
    path: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textMuted },
    dot: { color: theme.colors.textMuted, fontSize: 12 },
    title: { ...theme.typography.label, fontSize: 15, letterSpacing: 0.3, color: theme.colors.textPrimary, marginTop: 3 },
    description: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2, lineHeight: 17 },
    reward: { paddingHorizontal: theme.spacing.sm, paddingVertical: 5, borderRadius: theme.radius.xs, backgroundColor: theme.colors.surfaceSecondary, borderWidth: 1, borderColor: theme.colors.border },
    rewardDone: { backgroundColor: theme.colors.successSoft },
    rewardText: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    rewardTextDone: { color: theme.colors.success },
    progressRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, marginTop: theme.spacing.md },
    progressBarWrap: { flex: 1 },
    progressLabel: { ...theme.typography.mono, fontSize: 12, color: theme.colors.textPrimary },
    bottomRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.spacing.sm, gap: theme.spacing.md },
    meta: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textMuted, flex: 1 },
    difficulty: { ...theme.typography.monoSmall, fontSize: 10 },
    diffBadge: { paddingHorizontal: theme.spacing.sm, paddingVertical: 3, borderRadius: theme.radius.xs, borderWidth: 1, alignSelf: 'flex-start' },
    diffBadgeText: { ...theme.typography.monoSmall, fontSize: 10 },
    claimBtn: {
      marginTop: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.radius.sm,
      borderWidth: 1, borderColor: theme.colors.accentCyan, paddingVertical: theme.spacing.md, alignItems: 'center',
    },
    claimText: { ...theme.typography.label, fontSize: 14, letterSpacing: 0.5, color: theme.colors.onPrimary },
  });
}

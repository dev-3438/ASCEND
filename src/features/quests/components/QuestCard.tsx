import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { Quest } from '@/types/quest';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';

interface QuestCardProps {
  quest: Quest;
  onPress?: () => void;
}

const CADENCE_LABELS: Record<Quest['cadence'], string> = {
  daily: 'DAILY',
  weekly: 'WEEKLY',
  custom: 'CUSTOM',
};

export function QuestCard({ quest, onPress }: QuestCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const pathColors = quest.pathId ? theme.pathColors[quest.pathId] : null;
  const tint = pathColors?.main ?? theme.colors.primary;
  const tintSoft = pathColors?.soft ?? theme.colors.primarySoft;
  const completed = quest.status === 'completed';

  const inner = (
    <>
      <View style={[styles.iconWrap, { backgroundColor: tintSoft }]}>
        <AppIcon name={completed ? 'check' : 'target'} size={22} color={tint} />
      </View>
      <View style={styles.texts}>
        <View style={styles.metaRow}>
          <Text style={[styles.cadence, { color: tint }]}>{CADENCE_LABELS[quest.cadence]}</Text>
          {pathColors ? null : null}
          <Text style={styles.dot}>·</Text>
          <Text style={styles.progressLabel}>{quest.progressLabel}</Text>
        </View>
        <Text style={styles.title} numberOfLines={1}>
          {quest.title}
        </Text>
        <Text style={styles.description} numberOfLines={2}>
          {quest.description}
        </Text>
      </View>
      <View style={[styles.reward, completed && styles.rewardDone]}>
        <Text style={[styles.rewardText, completed && styles.rewardTextDone]}>
          {completed ? 'DONE' : `+${quest.rewardXpPreview} XP`}
        </Text>
      </View>
    </>
  );

  if (!onPress) {
    return (
      <SystemCard style={styles.card} accent={tint} accessibilityLabel={`${quest.title}, ${quest.progressLabel}`}>
        <View style={styles.row}>{inner}</View>
      </SystemCard>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${quest.title}, ${quest.progressLabel}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <SystemCard style={styles.card} accent={tint}>
        <View style={styles.row}>{inner}</View>
      </SystemCard>
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.md },
    pressed: { opacity: 0.85 },
    row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: {
      width: 44,
      height: 44,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    cadence: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textSecondary },
    dot: { color: theme.colors.textMuted, fontSize: 12 },
    progressLabel: { ...theme.typography.monoSmall, color: theme.colors.textMuted },
    title: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary, marginTop: 3 },
    description: {
      ...theme.typography.caption,
      color: theme.colors.textSecondary,
      marginTop: 2,
      lineHeight: 17,
    },
    reward: {
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: 5,
      borderRadius: theme.radius.xs,
      backgroundColor: theme.colors.surfaceSecondary,
    },
    rewardDone: { backgroundColor: theme.colors.successSoft },
    rewardText: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    rewardTextDone: { color: theme.colors.success },
  });
}

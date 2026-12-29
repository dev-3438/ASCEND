import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { AcademicTerm } from '@/types/academic';
import { formatNumber } from '@/utils/progress';
import { SystemCard } from '@/components/ui/SystemCard';

interface TermCardProps {
  term: AcademicTerm;
  subjectsCount: number;
  /** Preformatted score line, e.g. "SGPA 8.42" or null when not calculable. */
  scoreLabel: string | null;
  creditsEarned: number;
  onPress: () => void;
}

const STATUS_LABELS: Record<AcademicTerm['status'], string> = {
  upcoming: 'Upcoming',
  ongoing: 'Ongoing',
  completed: 'Completed',
};

export function TermCard({ term, subjectsCount, scoreLabel, creditsEarned, onPress }: TermCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const statusTint =
    term.status === 'completed'
      ? theme.colors.success
      : term.status === 'ongoing'
        ? theme.colors.primary
        : theme.colors.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${term.name}, ${STATUS_LABELS[term.status]}${scoreLabel ? `, ${scoreLabel}` : ''}`}
      style={({ pressed }) => [pressed && styles.pressed]}
    >
      <SystemCard style={styles.card} accent={statusTint}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {term.name}
          </Text>
          <View style={[styles.statusPill, { backgroundColor: `${statusTint}1F`, borderColor: `${statusTint}45` }]}>
            <Text style={[styles.statusText, { color: statusTint }]}>{STATUS_LABELS[term.status].toUpperCase()}</Text>
          </View>
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {[term.academicYearLabel, `${subjectsCount} subject${subjectsCount === 1 ? '' : 's'}`, `${formatNumber(creditsEarned)} credits earned`]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        {scoreLabel ? <Text style={styles.score}>{scoreLabel}</Text> : null}
      </SystemCard>
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.lg },
    pressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
    topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.md },
    name: { ...theme.typography.heading, color: theme.colors.textPrimary, flex: 1 },
    statusPill: {
      paddingHorizontal: theme.spacing.sm,
      paddingVertical: 3,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
    },
    statusText: { ...theme.typography.monoSmall, fontSize: 10 },
    meta: { ...theme.typography.monoSmall, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
    score: { ...theme.typography.mono, fontSize: 13, fontWeight: '700', color: theme.colors.primary, marginTop: theme.spacing.sm },
  });
}

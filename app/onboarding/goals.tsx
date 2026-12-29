import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { useProgressionStore } from '@/stores/progressionStore';
import { getEnabledPathIds, getGlobalProgress } from '@/services/playerSelectors';
import { PATH_META } from '@/constants/paths';
import type { EducationLevel } from '@/types/player';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SystemCard } from '@/components/ui/SystemCard';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';

const EDUCATION_LABELS: Record<EducationLevel, string> = {
  school: 'School',
  diploma: 'Diploma',
  undergraduate: 'Undergraduate',
  postgraduate: 'Postgraduate',
  other: 'Other / self-learning',
};

export default function OnboardingGoalsScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const player = useProgressionStore((s) => s.player);
  const global = getGlobalProgress(player);
  const enabledNames = getEnabledPathIds(player).map((pathId) => PATH_META[pathId].title);
  const enabledLabel = enabledNames.length > 0 ? enabledNames.join(' · ') : 'No paths enabled yet';

  const summaryRows: readonly { label: string; value: string }[] = [
    { label: 'Username', value: player.username },
    { label: 'Education', value: EDUCATION_LABELS[player.educationLevel] },
    { label: 'Enabled paths', value: enabledLabel },
    { label: 'Global progress', value: `Level ${global.level} · ${global.rank.label}` },
    { label: 'Goals', value: 'Per-path targets arrive in Phase 3' },
  ];

  return (
    <AppScreen scroll>
      <AppHeader title="Set your goals" subtitle="Step 4 of 4 · Almost ready, Player" showBack />

      <SystemCard style={styles.card}>
        <View style={styles.identityRow}>
          <PlayerAvatar avatarId={player.avatarId} displayName={player.username} size={64} />
          <View style={styles.texts}>
            <Text style={styles.title}>Your real life. Your progression.</Text>
            <Text style={styles.body}>
              Review your local player profile, then enter ASCEND. Goal-setting per path (targets
              and commitments) is designed as this final step and arrives in Phase 3.
            </Text>
          </View>
        </View>
        <View style={styles.rows}>
          {summaryRows.map((row) => (
            <View key={row.label} style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>{row.label}</Text>
              <Text style={styles.summaryValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </SystemCard>

      <PrimaryButton
        title="Enter ASCEND"
        onPress={() => router.replace('/(tabs)')}
        accessibilityLabel="Enter ASCEND"
      />
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { marginBottom: theme.spacing.xl },
    identityRow: { flexDirection: 'row', gap: theme.spacing.lg, alignItems: 'center' },
    texts: { flex: 1 },
    title: { ...theme.typography.heading, color: theme.colors.textPrimary },
    body: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
    rows: { marginTop: theme.spacing.lg, gap: theme.spacing.sm },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: theme.spacing.md,
    },
    summaryLabel: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
    summaryValue: { ...theme.typography.label, color: theme.colors.textPrimary, textAlign: 'right', flexShrink: 1 },
  });
}

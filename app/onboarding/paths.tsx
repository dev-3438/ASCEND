import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { PATH_ORDER } from '@/constants/paths';
import { useProgressionStore } from '@/stores/progressionStore';
import { toPathViewModel } from '@/services/playerSelectors';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SystemCard } from '@/components/ui/SystemCard';
import { PathToggleRow } from '@/features/progression/components/PathToggleRow';

export default function OnboardingPathsScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const player = useProgressionStore((s) => s.player);
  const setPathEnabled = useProgressionStore((s) => s.setPathEnabled);

  return (
    <AppScreen scroll>
      <AppHeader title="Choose your paths" subtitle="Step 3 of 4 · Not everyone enables every path" showBack />
      <Text style={styles.intro}>
        Each path levels independently and keeps its own XP. Disabling a path preserves its
        progress but stops new rewards and quests until you re-enable it.
      </Text>
      <SystemCard style={[styles.card, styles.cardPad]}>
        {PATH_ORDER.map((pathId) => (
          <PathToggleRow
            key={pathId}
            path={toPathViewModel(player, pathId)}
            onToggle={(enabled) => setPathEnabled(pathId, enabled)}
          />
        ))}
      </SystemCard>
      <PrimaryButton title="Continue" onPress={() => router.push('/onboarding/goals')} />
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    intro: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginBottom: theme.spacing.lg },
    card: { marginBottom: theme.spacing.xl },
    cardPad: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  });
}

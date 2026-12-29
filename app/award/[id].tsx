import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { RarityBadge, SystemWindow, rarityColor } from '@/components/system/SystemUI';
import { InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';
import { ACHIEVEMENT_DEFINITIONS } from '@/constants/gamification';
import { useGamificationStore } from '@/stores/gamificationStore';
import { formatDateTime, formatRelativeTime } from '@/utils/dates';
import type { AppTheme } from '@/types/theme';

function conditionText(def: (typeof ACHIEVEMENT_DEFINITIONS)[number]): string {
  const c = def.condition;
  if (c.kind === 'level') return `Reach global Level ${c.target}`;
  if (c.kind === 'streak') return `Reach a ${c.target}-day activity streak`;
  return def.description;
}
import { PATH_META } from '@/constants/paths';

function paramId(raw: string | string[] | undefined): string | undefined {
  return (Array.isArray(raw) ? raw[0] : raw) || undefined;
}

export default function AwardDetailScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const unlocks = useGamificationStore((s) => s.achievementUnlocks);
  const hydrated = useGamificationStore((s) => s.hasHydrated);
  const def = ACHIEVEMENT_DEFINITIONS.find((d) => d.id === id);
  const unlock = def ? unlocks.find((u) => u.achievementId === def.id) : undefined;

  if (!def) {
    return (
      <AppScreen scroll>
        <AppHeader title="Achievement" subtitle="Unknown" showBack />
        <LoadingOrEmpty hydrated={hydrated} icon="trophy" title="Achievement not found" message="This achievement definition does not exist in the current System catalogue.">
          <View style={styles.action}><PrimaryButton title="Back to Awards" onPress={() => router.replace('/(tabs)/awards')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const hidden = def.hidden && !unlock;
  const frame = unlock ? rarityColor(theme, def.rarity) : theme.colors.border;

  return (
    <AppScreen scroll>
      <AppHeader title={hidden ? 'Hidden Achievement' : def.name} subtitle={unlock ? 'Unlocked' : 'Locked'} showBack />
      <SystemWindow accent={frame}>
        <View style={styles.badgeRow}>
          <RarityBadge rarity={def.rarity} />
          <Text style={styles.category}>{def.category.toUpperCase()}</Text>
        </View>
        <Text style={styles.description}>{hidden ? 'This achievement is hidden until you discover its condition through real progress.' : def.description}</Text>
        <View style={styles.infoBlock}>
          <InfoRow label="Status" value={unlock ? 'Unlocked' : 'Locked'} />
          <InfoRow label="Unlock condition" value={hidden ? 'Hidden' : conditionText(def)} />
          <InfoRow label="Reward" value={`${def.rewardXP} XP (once)`} />
          <InfoRow label="Path attribution" value={def.pathId ? PATH_META[def.pathId].title : 'Global (Achievements path)'} />
          {unlock ? <InfoRow label="Unlocked" value={`${formatRelativeTime(unlock.unlockedAt)} · ${formatDateTime(unlock.unlockedAt)}`} /> : null}
          {unlock ? <InfoRow label="Verification" value={unlock.verification === 'VERIFIED' ? 'System-verified from your recorded activities' : unlock.verification} /> : null}
        </View>
      </SystemWindow>
      <View style={styles.note}>
        <MutedText>
          System achievements unlock only from real recorded activities on this device and pay their reward exactly once.
          Achievements you record yourself keep their own self-reported/evidence labels in the Collection — the two are never confused.
        </MutedText>
      </View>
      <View style={styles.action}>
        <PrimaryButton title="View all achievements" onPress={() => router.replace('/(tabs)/awards')} />
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginBottom: theme.spacing.md },
    category: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    description: { ...theme.typography.body, color: theme.colors.textSecondary, lineHeight: 23 },
    infoBlock: { marginTop: theme.spacing.lg },
    note: { marginTop: theme.spacing.xl },
    action: { marginTop: theme.spacing.xl },
  });
}

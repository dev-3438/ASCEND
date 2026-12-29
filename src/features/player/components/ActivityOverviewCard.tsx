import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { Player } from '@/types/player';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { useGamificationStore } from '@/stores/gamificationStore';
import { currentStreakOn } from '@/services/gamificationService';
import { toDateKey } from '@/utils/dates';

interface ActivityOverviewCardProps {
  player: Player;
}

export function ActivityOverviewCard({ player }: ActivityOverviewCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stats = player.statistics;
  const gamStreak = useGamificationStore((s) => s.streak);
  const unlockCount = useGamificationStore((s) => s.achievementUnlocks.length);
  // Phase 4 streak engine is authoritative once it has activity; fall back to the
  // legacy engine statistics for pre-Phase-4 demo history.
  const currentStreak = gamStreak.currentStreak > 0 ? currentStreakOn(gamStreak, toDateKey(new Date())) : stats.currentStreak;
  const longestStreak = Math.max(gamStreak.longestStreak, gamStreak.currentStreak > 0 ? 0 : stats.longestStreak);

  const items: readonly { icon: AppIconName; tint: string; soft: string; value: string; label: string }[] = [
    { icon: 'target', tint: theme.colors.primary, soft: theme.colors.primarySoft, value: String(stats.totalActivities), label: 'Total activities' },
    { icon: 'zap', tint: theme.colors.gold, soft: theme.colors.goldSoft, value: String(currentStreak), label: 'Current streak' },
    { icon: 'medal', tint: theme.colors.accentCyan, soft: theme.colors.accentCyanSoft, value: String(longestStreak), label: 'Longest streak' },
    { icon: 'trophy', tint: theme.colors.purple, soft: theme.colors.purpleSoft, value: String(unlockCount), label: 'Achievements unlocked' },
  ];

  return (
    <SystemCard
      accessibilityLabel={`${stats.totalActivities} activities, ${currentStreak} day current streak, ${longestStreak} day longest streak, ${unlockCount} achievements unlocked`}
    >
      <View style={styles.grid}>
        {items.map((item) => (
          <View key={item.label} style={styles.cell}>
            <View style={[styles.iconWrap, { backgroundColor: item.soft }]}>
              <AppIcon name={item.icon} size={18} color={item.tint} />
            </View>
            <View>
              <Text style={styles.value}>{item.value}</Text>
              <Text style={styles.label}>{item.label}</Text>
            </View>
          </View>
        ))}
      </View>
    </SystemCard>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.lg },
    cell: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, flexBasis: '44%', flexGrow: 1 },
    iconWrap: {
      width: 38,
      height: 38,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    value: { ...theme.typography.monoLarge, fontSize: 17, color: theme.colors.textPrimary },
    label: { ...theme.typography.monoSmall, fontSize: 9, color: theme.colors.textMuted, marginTop: 3 },
  });
}

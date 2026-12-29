import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { Player } from '@/types/player';
import { getGlobalProgress } from '@/services/playerSelectors';
import { getAvatarPreset } from '@/constants/avatars';
import { formatNumber } from '@/utils/progress';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { PlayerLevelBadge } from '@/components/ui/PlayerLevelBadge';
import { XPBar } from '@/components/ui/XPBar';
import { RankBadge, SystemDivider, SystemWindow, PlayerAvatarFrame } from '@/components/system/SystemUI';

/** Global player status panel. Every number derives from the progression engine. */
export function PlayerStatusCard({ player }: { player: Player }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const global = getGlobalProgress(player);
  const accent = theme.colors.primary;
  const percent = Math.round(global.progressRatio * 100);

  const stats: readonly { label: string; value: string }[] = [
    { label: 'TOTAL XP', value: formatNumber(global.totalXP) },
    { label: 'IN LEVEL', value: `${formatNumber(global.currentLevelXP)}` },
    { label: 'TO NEXT LV', value: `${formatNumber(global.remainingXP)}` },
  ];

  return (
    <SystemWindow
      accent={accent}
      accessibilityLabel={`${player.username}, global level ${global.level}, ${global.rank.label}, ${global.rank.title}`}
    >
      <View style={styles.topRow}>
        <PlayerAvatarFrame accent={accent}>
          <PlayerAvatar avatarId={player.avatarId} displayName={player.username} size={64} />
        </PlayerAvatarFrame>
        <View style={styles.identity}>
          <Text style={styles.kicker}>PLAYER STATUS // GLOBAL</Text>
          <Text style={styles.name} numberOfLines={1}>
            {getAvatarPreset(player.avatarId).name}
          </Text>
          <Text style={styles.username} numberOfLines={1}>
            @{player.username}
          </Text>
          <View style={styles.badges}>
            <PlayerLevelBadge level={global.level} />
            <RankBadge label={global.rank.label} tier={global.rank.tier} />
          </View>
        </View>
      </View>

      <SystemDivider accent={accent} />
      <View style={styles.xpHeaderRow}>
        <Text style={styles.xpHeaderLabel}>GLOBAL XP</Text>
        <Text style={styles.xpHeaderValue}>
          {formatNumber(global.currentLevelXP)} / {formatNumber(global.xpToNextLevel)} XP
        </Text>
      </View>
      <XPBar
        label="Global XP"
        xp={global.currentLevelXP}
        xpToNextLevel={global.xpToNextLevel}
        color={accent}
        compact
      />
      <View style={styles.metaRow}>
        <Text style={styles.rankTitle} numberOfLines={1}>
          {global.rank.title} · {formatNumber(global.totalXP)} total XP
        </Text>
        <Text style={styles.percent}>{percent}% TO LEVEL {global.level + 1}</Text>
      </View>

      <View style={styles.statRow}>
        {stats.map((s) => (
          <View key={s.label} style={styles.statCell}>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>
    </SystemWindow>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    topRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
    identity: { flex: 1 },
    kicker: { ...theme.typography.monoSmall, color: theme.colors.accentCyan, marginBottom: 4 },
    name: { ...theme.typography.title, fontSize: 20, lineHeight: 26, letterSpacing: 0.4, color: theme.colors.textPrimary },
    username: { ...theme.typography.monoSmall, color: theme.colors.textSecondary, marginTop: 2 },
    badges: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
    xpHeaderRow: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: theme.spacing.sm,
    },
    xpHeaderLabel: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    xpHeaderValue: { ...theme.typography.mono, fontSize: 12, color: theme.colors.textPrimary },
    metaRow: {
      flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline',
      gap: theme.spacing.md, marginTop: theme.spacing.sm,
    },
    rankTitle: { ...theme.typography.caption, color: theme.colors.textMuted, flex: 1 },
    percent: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    statRow: {
      flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.lg,
      paddingTop: theme.spacing.md, borderTopWidth: 1, borderTopColor: theme.colors.border,
    },
    statCell: { flex: 1 },
    statValue: { ...theme.typography.monoLarge, fontSize: 15, color: theme.colors.textPrimary },
    statLabel: { ...theme.typography.monoSmall, fontSize: 9, color: theme.colors.textMuted, marginTop: 3 },
  });
}

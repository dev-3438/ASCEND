import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { Player } from '@/types/player';
import { getGlobalProgress } from '@/services/playerSelectors';
import { formatNumber } from '@/utils/progress';
import { SystemWindow } from '@/components/system/SystemUI';
import { AppIcon } from '@/components/system/AppIcon';

interface NextMilestoneCardProps {
  player: Player;
}

/** Dynamically computed next global level / rank milestone. */
export function NextMilestoneCard({ player }: NextMilestoneCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const global = getGlobalProgress(player);

  const rankLine = global.rank.nextTier
    ? `${global.rank.levelsToNextRank} level${global.rank.levelsToNextRank === 1 ? '' : 's'} until ${global.rank.nextTier}-RANK`
    : 'Top rank reached — keep ascending.';

  return (
    <SystemWindow
      accent={theme.colors.accentCyan}
      accessibilityLabel={`Next milestone: ${formatNumber(global.remainingXP)} XP until Level ${global.level + 1}. ${rankLine}`}
    >
      <View style={styles.row}>
        <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
          <AppIcon name="target" size={22} color={theme.colors.primary} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.kicker}>NEXT MILESTONE</Text>
          <Text style={styles.title}>
            {formatNumber(global.remainingXP)} XP until Level {global.level + 1}
          </Text>
          <Text style={styles.subtitle}>Next milestone</Text>
          <Text style={styles.rankLine}>{rankLine}</Text>
        </View>
      </View>
    </SystemWindow>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: {
      width: 44,
      height: 44,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    kicker: { ...theme.typography.monoSmall, color: theme.colors.accentCyan, marginBottom: 3 },
    title: { ...theme.typography.heading, letterSpacing: 0.3, color: theme.colors.textPrimary },
    subtitle: { ...theme.typography.overline, color: theme.colors.textMuted, marginTop: 3 },
    rankLine: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 4 },
  });
}

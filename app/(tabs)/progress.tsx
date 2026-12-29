import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { PATH_ORDER } from '@/constants/paths';
import { useProgressionStore } from '@/stores/progressionStore';
import { getGlobalProgress, toPathViewModel } from '@/services/playerSelectors';
import { MODULE_ROUTES } from '@/services/dashboardSelectors';
import { useRealPathStats } from '@/features/shared/useModuleDashboard';
import { formatNumber } from '@/utils/progress';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { DemoNotice } from '@/components/ui/DemoNotice';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PathCard } from '@/components/cards/PathCard';
import { PathToggleRow } from '@/features/progression/components/PathToggleRow';
import { AppIcon } from '@/components/system/AppIcon';
import { RankBadge, SystemWindow } from '@/components/system/SystemUI';
import { XPBar } from '@/components/ui/XPBar';

export default function ProgressScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const player = useProgressionStore((s) => s.player);
  const setPathEnabled = useProgressionStore((s) => s.setPathEnabled);

  const pathStats = useRealPathStats();
  const global = getGlobalProgress(player);
  const enabledPaths = PATH_ORDER.filter((pathId) => player.paths[pathId]?.enabled);
  const disabledPaths = PATH_ORDER.filter((pathId) => !player.paths[pathId]?.enabled);

  return (
    <AppScreen scroll>
      <AppHeader title="Progress" subtitle="Every path levels on its own" />
      <DemoNotice />

      <SystemWindow accent={theme.colors.primary} accessibilityLabel={`Global progression, level ${global.level}, ${global.rank.label}`}>
        <View style={styles.globalTop}>
          <Text style={styles.globalKicker}>GLOBAL PROGRESSION</Text>
          <RankBadge label={global.rank.label} tier={global.rank.tier} />
        </View>
        <Text style={styles.globalLevel}>LEVEL {global.level}</Text>
        <Text style={styles.globalSub}>{global.rank.title} · {formatNumber(global.totalXP)} total XP</Text>
        <View style={styles.globalBar}>
          <XPBar xp={global.currentLevelXP} xpToNextLevel={global.xpToNextLevel} color={theme.colors.primary} compact />
        </View>
        <Text style={styles.globalMeta}>{formatNumber(global.currentLevelXP)} / {formatNumber(global.xpToNextLevel)} XP · {formatNumber(global.remainingXP)} to Level {global.level + 1}</Text>
      </SystemWindow>

      <View style={styles.section}>
      <SectionHeader
        title="Progression Paths"
        subtitle={`${enabledPaths.length} enabled · global Level ${global.level} · ${global.rank.label}`}
      />
      <View style={styles.stack}>
        {enabledPaths.map((pathId) => (
          <PathCard
            key={pathId}
            path={toPathViewModel(player, pathId, pathStats[pathId])}
            variant="list"
            onPress={() => router.push(MODULE_ROUTES[pathId])}
          />
        ))}
      </View>
      </View>

      {disabledPaths.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Disabled Paths"
            subtitle="XP is preserved, but disabled paths earn nothing"
          />
          <SystemCard style={styles.cardPad}>
            {disabledPaths.map((pathId) => (
              <PathToggleRow
                key={pathId}
                path={toPathViewModel(player, pathId)}
                onToggle={(enabled) => setPathEnabled(pathId, enabled)}
              />
            ))}
          </SystemCard>
        </View>
      ) : null}

      <View style={styles.section}>
        <SystemCard accessibilityLabel="How progression works">
          <View style={styles.row}>
            <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
              <AppIcon name="info" size={20} color={theme.colors.primary} />
            </View>
            <View style={styles.texts}>
              <Text style={styles.cardTitle}>How ASCEND progression works</Text>
              <Text style={styles.cardBody}>
                Every activity awards the same XP to its path and to your global total
                ({formatNumber(global.totalXP)} XP · Level {global.level}). Path levels come from
                path XP only — your global level is never averaged or summed from them. Rank (
                {global.rank.label}) follows global level alone.
              </Text>
              <Text style={styles.cardNote}>
                Level costs grow by +50 XP per level (see constants/progression.ts). Reversals
                are recorded as compensating ledger entries, never deletions.
              </Text>
            </View>
          </View>
        </SystemCard>
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    stack: { gap: theme.spacing.md },
    section: { marginTop: theme.spacing.xxl },
    cardPad: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
    row: { flexDirection: 'row', gap: theme.spacing.md },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    cardTitle: { ...theme.typography.heading, letterSpacing: 0.3, color: theme.colors.textPrimary },
    cardBody: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
    cardNote: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.md },
    globalTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    globalKicker: { ...theme.typography.monoSmall, color: theme.colors.accentCyan },
    globalLevel: { ...theme.typography.monoLarge, fontSize: 26, lineHeight: 32, letterSpacing: 2, color: theme.colors.textPrimary, marginTop: theme.spacing.md },
    globalSub: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 4 },
    globalBar: { marginTop: theme.spacing.lg },
    globalMeta: { ...theme.typography.monoSmall, color: theme.colors.textMuted, marginTop: theme.spacing.sm },
  });
}

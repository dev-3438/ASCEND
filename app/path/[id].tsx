import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { PATH_IDS, type PathId } from '@/types/progression';
import { PATH_META } from '@/constants/paths';
import { useProgressionStore } from '@/stores/progressionStore';
import {
  getPathProgress,
  selectActivityHistory,
  toPathViewModel,
} from '@/services/playerSelectors';
import { formatNumber } from '@/utils/progress';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { DemoNotice } from '@/components/ui/DemoNotice';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { XPBar } from '@/components/ui/XPBar';
import { AppIcon } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';
import { PlayerLevelBadge } from '@/components/ui/PlayerLevelBadge';
import { PathToggleRow } from '@/features/progression/components/PathToggleRow';
import { ActivityRow } from '@/features/progression/components/ActivityRow';
import { MODULE_ROUTES } from '@/services/dashboardSelectors';
import { useRealPathStats } from '@/features/shared/useModuleDashboard';

function parsePathId(raw: string | string[] | undefined): PathId | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return null;
  return (PATH_IDS as readonly string[]).includes(value) ? (value as PathId) : null;
}

export default function PathDetailScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const params = useLocalSearchParams<{ id: string }>();
  const pathId = parsePathId(params.id);

  const player = useProgressionStore((s) => s.player);
  const transactions = useProgressionStore((s) => s.transactions);
  const setPathEnabled = useProgressionStore((s) => s.setPathEnabled);
  const pathStats = useRealPathStats();

  if (!pathId) {
    return (
      <AppScreen scroll>
        <AppHeader title="Path" subtitle="Unknown progression path" showBack />
        <SystemCard>
          <Text style={styles.body}>This path does not exist in ASCEND yet.</Text>
        </SystemCard>
        <View style={styles.action}>
          <PrimaryButton title="Back to dashboard" onPress={() => router.replace('/(tabs)')} />
        </View>
      </AppScreen>
    );
  }

  const meta = PATH_META[pathId];
  const colors = theme.pathColors[pathId];
  const progress = getPathProgress(player, pathId);
  const viewModel = toPathViewModel(player, pathId, pathStats[pathId]);
  const recentItems = selectActivityHistory(transactions, pathId).slice(0, 5);

  const detailRows: readonly { label: string; value: string }[] = [
    { label: 'Current level', value: `Level ${progress.level}` },
    { label: 'Total path XP', value: `${formatNumber(progress.totalXP)} XP` },
    { label: 'XP in current level', value: `${formatNumber(progress.currentLevelXP)} / ${formatNumber(progress.xpToNextLevel)} XP` },
    { label: 'Remaining to next level', value: `${formatNumber(progress.remainingXP)} XP` },
    { label: 'Level progress', value: `${Math.round(progress.progressRatio * 100)}%` },
    { label: pathStats[pathId].statLabel, value: pathStats[pathId].statValue },
  ];

  return (
    <AppScreen scroll>
      <AppHeader title={meta.title} subtitle={meta.subtitle} showBack />
      <DemoNotice />

      <SystemCard accessibilityLabel={`${meta.title}, level ${progress.level}, ${formatNumber(progress.totalXP)} total XP`}>
        <View style={styles.headerRow}>
          <View style={[styles.iconWrap, { backgroundColor: colors.soft }]}>
            <AppIcon name={PATH_ICONS[pathId]} size={26} color={colors.main} />
          </View>
          <View style={styles.headerTexts}>
            <Text style={styles.pathTitle}>{meta.title}</Text>
            <Text style={styles.pathSubtitle}>{meta.subtitle}</Text>
          </View>
          <PlayerLevelBadge level={progress.level} accent={colors.main} />
        </View>

        <View style={styles.divider} />
        <XPBar
          label={`${meta.title} XP`}
          xp={progress.currentLevelXP}
          xpToNextLevel={progress.xpToNextLevel}
          color={colors.main}
        />

        <View style={styles.rows}>
          {detailRows.map((row) => (
            <View key={row.label} style={styles.detailRow}>
              <Text style={styles.detailLabel}>{row.label}</Text>
              <Text style={styles.detailValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </SystemCard>

      <View style={styles.section}>
        <SectionHeader title="Path Status" subtitle="Disabled paths keep their XP but earn nothing" />
        <SystemCard style={styles.cardPad}>
          <PathToggleRow
            path={viewModel}
            onToggle={(enabled) => setPathEnabled(pathId, enabled)}
          />
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Recent Activity" subtitle={`Latest ${meta.title} ledger entries`} />
        {recentItems.length > 0 ? (
          <View style={styles.stack}>
            {recentItems.map((item) => (
              <ActivityRow key={item.id} item={item} />
            ))}
          </View>
        ) : (
          <EmptyState
            icon={<AppIcon name="clock" size={26} color={colors.main} />}
            title={`No ${meta.title} activity yet`}
            message="Activities you log in this module (or via History demo rewards) will appear here with their XP entries."
          />
        )}
      </View>

      <View style={styles.section}>
        <SystemCard>
          <View style={styles.placeholderRow}>
            <View style={[styles.iconWrapSmall, { backgroundColor: colors.soft }]}>
              <AppIcon name={PATH_ICONS[pathId]} size={20} color={colors.main} />
            </View>
            <View style={styles.texts}>
              <Text style={styles.cardTitle}>{meta.title} module</Text>
              <Text style={styles.body}>
                {pathStats[pathId].statLabel}: {pathStats[pathId].statValue}. Real records from this module drive the metric above — XP stays fully independent.
              </Text>
              <Text style={styles.note}>
                {progress.enabled ? 'Open the module to add or edit records.' : 'This path is disabled: open it to view records, but XP rewards stay paused until you re-enable it in Profile.'}
              </Text>
            </View>
          </View>
          <View style={styles.action}>
            <PrimaryButton title={`Open ${meta.title} dashboard`} onPress={() => router.push(MODULE_ROUTES[pathId])} accessibilityLabel={`Open ${meta.title} module dashboard`} />
          </View>
        </SystemCard>
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    body: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
    action: { marginTop: theme.spacing.lg },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: {
      width: 50,
      height: 50,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapSmall: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    headerTexts: { flex: 1 },
    pathTitle: { ...theme.typography.title, fontSize: 20, color: theme.colors.textPrimary },
    pathSubtitle: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: 2 },
    divider: { height: 1, backgroundColor: theme.colors.border, marginVertical: theme.spacing.lg },
    rows: { marginTop: theme.spacing.lg, gap: theme.spacing.sm },
    detailRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: theme.spacing.md,
    },
    detailLabel: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
    detailValue: { ...theme.typography.label, color: theme.colors.textPrimary },
    section: { marginTop: theme.spacing.xxl },
    cardPad: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
    stack: { gap: theme.spacing.md },
    placeholderRow: { flexDirection: 'row', gap: theme.spacing.md },
    texts: { flex: 1 },
    cardTitle: { ...theme.typography.heading, color: theme.colors.textPrimary },
    note: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.sm },
  });
}

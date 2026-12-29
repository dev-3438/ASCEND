import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { PathId } from '@/types/progression';
import { PATH_META, PATH_ORDER } from '@/constants/paths';
import { useProgressionStore } from '@/stores/progressionStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useDsaStore } from '@/stores/dsaStore';
import { useGateStore } from '@/stores/gateStore';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { buildUnifiedActivity } from '@/services/unifiedActivity';
import { formatRelativeTime } from '@/utils/dates';
import { SystemCard } from '@/components/ui/SystemCard';
import { selectActivityHistory } from '@/services/playerSelectors';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { DemoNotice } from '@/components/ui/DemoNotice';
import { EmptyState } from '@/components/ui/EmptyState';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { XPGainIndicator } from '@/components/ui/XPGainIndicator';
import { AppIcon } from '@/components/system/AppIcon';
import { ActivityRow } from '@/features/progression/components/ActivityRow';
import { DemoActivityPanel } from '@/features/progression/components/DemoActivityPanel';
import type { ActivityHistoryItem } from '@/types/activity';

type HistoryFilter = PathId | 'all';

const FILTERS: readonly { id: HistoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  ...PATH_ORDER.map((pathId) => ({
    id: pathId as HistoryFilter,
    label: PATH_META[pathId].title,
  })),
];

export default function ActivityHistoryScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const transactions = useProgressionStore((s) => s.transactions);
  const reverseTransaction = useProgressionStore((s) => s.reverseTransaction);
  const lastGain = useProgressionStore((s) => s.lastGain);
  const clearLastGain = useProgressionStore((s) => s.clearLastGain);

  const items = useMemo(
    () => selectActivityHistory(transactions, filter),
    [transactions, filter],
  );

  const academicsHistory = useAcademicsStore((s) => s.history);
  const dsaHistory = useDsaStore((s) => s.history);
  const gateHistory = useGateStore((s) => s.history);
  const achievementsHistory = useAchievementsStore((s) => s.history);
  const enabledPaths = useProgressionStore((s) => s.player.paths);

  const domainItems = useMemo(() => {
    const enabled = PATH_ORDER.filter((id) => enabledPaths[id]?.enabled);
    const all = buildUnifiedActivity({
      transactions: [],
      academicsHistory, dsaHistory, gateHistory, achievementsHistory,
      enabledPaths: enabled,
    });
    return all.filter((i) => filter === 'all' || i.path === filter).slice(0, 12);
  }, [academicsHistory, dsaHistory, gateHistory, achievementsHistory, enabledPaths, filter]);

  const handleReverse = (item: ActivityHistoryItem) => {
    setErrorMessage(null);
    const result = reverseTransaction(item.id);
    if (!result.ok) {
      setErrorMessage(result.message);
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader
        title="Activity History"
        subtitle="Chronological XP ledger"
        showBack
      />
      <DemoNotice />

      <SectionHeader
        title="Log Activity"
        subtitle="Demo rewards through the XP engine — watch the floating XP confirm each award"
      />
      <View style={styles.panelWrap}>
        <DemoActivityPanel />
        <XPGainIndicator gain={lastGain} onDone={clearLastGain} />
      </View>

      {errorMessage ? (
        <Text style={styles.error} accessibilityRole="alert">
          {errorMessage}
        </Text>
      ) : null}

      <View style={styles.section}>
        <SectionHeader
          title="History"
          subtitle={
            items.length === 0
              ? 'No entries match this filter'
              : `${items.length} ${items.length === 1 ? 'entry' : 'entries'} · newest first`
          }
        />
        <View style={styles.filters} accessibilityLabel="Filter history by path">
          {FILTERS.map((item) => {
            const selected = filter === item.id;
            const tint =
              item.id === 'all' ? theme.colors.primary : theme.pathColors[item.id].main;
            return (
              <Pressable
                key={item.id}
                onPress={() => setFilter(item.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`Show ${item.label} activities`}
                style={[
                  styles.chip,
                  selected && { borderColor: tint, backgroundColor: theme.colors.surfaceSecondary },
                ]}
              >
                <Text style={[styles.chipText, selected && { color: tint }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {items.length > 0 ? (
          <View style={styles.stack}>
            {items.map((item) => (
              <ActivityRow key={item.id} item={item} onReverse={handleReverse} />
            ))}
          </View>
        ) : (
          <EmptyState
            icon={<AppIcon name="clock" size={26} color={theme.colors.primary} />}
            title={transactions.length === 0 ? 'No activity yet' : 'Nothing in this path yet'}
            message={
              transactions.length === 0
                ? 'Your ledger is empty. Log a demo activity above to create the first entry — nothing is invented here.'
                : 'No XP entries exist for this path. Activities logged for other paths will not appear here.'
            }
          />
        )}
      </View>

      <View style={styles.section}>
        <SectionHeader
          title="Module Activity"
          subtitle="Record changes from enabled paths — domain history, kept distinct from the XP ledger above"
        />
        {domainItems.length > 0 ? (
          <View style={styles.stack}>
            {domainItems.map((item) => (
              <SystemCard key={item.id}>
                <View style={styles.domainRow}>
                  <View style={[styles.domainDot, { backgroundColor: theme.pathColors[item.path].main }]} />
                  <View style={styles.domainTexts}>
                    <Text style={styles.domainTitle}>{item.title}</Text>
                    <Text style={styles.domainMeta}>{`${PATH_META[item.path].title} · ${formatRelativeTime(item.createdAt)}`}</Text>
                    <Text style={styles.domainDesc}>{item.description}</Text>
                  </View>
                </View>
              </SystemCard>
            ))}
          </View>
        ) : (
          <Text style={styles.domainEmpty}>No module record changes yet for this filter. Add subjects, problems, topics or achievements and they will appear here.</Text>
        )}
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    panelWrap: { position: 'relative' },
    section: { marginTop: theme.spacing.xxl },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginBottom: theme.spacing.xl },
    chip: {
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.sm,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
    },
    chipText: { ...theme.typography.label, color: theme.colors.textSecondary },
    stack: { gap: theme.spacing.md },
    error: { ...theme.typography.bodySmall, color: theme.colors.danger, marginTop: theme.spacing.md },
    domainRow: { flexDirection: 'row', gap: theme.spacing.md },
    domainDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
    domainTexts: { flex: 1 },
    domainTitle: { ...theme.typography.label, fontSize: 14, color: theme.colors.textPrimary },
    domainMeta: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    domainDesc: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: 3, lineHeight: 17 },
    domainEmpty: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
  });
}

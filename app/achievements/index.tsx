import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { getAchievementsSummary } from '@/services/achievementsService';
import { formatRelativeTime } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { CardTitle, InfoRow, LoadingOrEmpty, MutedText, NavRow, PathXPInfo, StatCell, StatGrid } from '@/features/shared/components/ModuleUI';

export default function AchievementsDashboardScreen() {
  const { theme } = useTheme();
  const records = useAchievementsStore((s) => s.records);
  const history = useAchievementsStore((s) => s.history);
  const hasHydrated = useAchievementsStore((s) => s.hasHydrated);
  const summary = useMemo(() => getAchievementsSummary(records), [records]);

  return (
    <AppScreen scroll>
      <AppHeader title="Achievements" subtitle="Your real-world collection — projects, certificates, awards and milestones" showBack />
      <PathXPInfo pathId="achievements" />
      {records.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="trophy" title="Your collection is empty" message="Add your first project, certificate or milestone. Rarity is your own label — the app never claims objective rarity or official verification.">
          <View style={styles.action}><PrimaryButton title="Add first achievement" onPress={() => router.push('/achievements/achievement-edit')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <View style={styles.section}>
            <SectionHeader title="Collection overview" />
            <SystemCard>
              <StatGrid>
                <StatCell label="Unlocked (recorded)" value={String(summary.total)} caption={summary.latest ? `Latest: ${summary.latest.title}` : ''} />
                <StatCell label="Categories" value={String(summary.byCategory.length)} caption={summary.byCategory[0] ? `Top: ${summary.byCategory[0].label}` : ''} />
                <StatCell label="With evidence" value={String(summary.evidenceAttachedCount)} caption="Links or local references you supplied" />
                <StatCell label="Verified (self-labelled)" value={String(summary.byVerification.find((v) => v.label === 'verified')?.count ?? 0)} caption="No official verification process exists in-app" />
              </StatGrid>
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="By category" />
            <SystemCard>
              {summary.byCategory.map((c) => <InfoRow key={c.label} label={c.label} value={`${c.count} achievement${c.count === 1 ? '' : 's'}`} />)}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Rarity distribution" subtitle="Your descriptive labels, not objective rarity" />
            <SystemCard>
              {summary.byRarity.map((r) => <InfoRow key={r.label} label={r.label} value={String(r.count)} />)}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Recent unlocks" actionLabel="Collection" onActionPress={() => router.push('/achievements/collection')} />
            <View style={styles.stack}>
              {summary.recent.slice(0, 4).map((r) => (
                <Pressable key={r.id} onPress={() => router.push(`/achievements/achievement?id=${r.id}`)} accessibilityRole="button" accessibilityLabel={r.title}>
                  <SystemCard>
                    <CardTitle>{r.title}</CardTitle>
                    <MutedText>{`${r.category} · ${r.rarity} · ${r.dateAchieved} · ${r.verificationStatus}`}</MutedText>
                  </SystemCard>
                </Pressable>
              ))}
            </View>
          </View>
        </>
      )}

      <View style={styles.section}>
        <SectionHeader title="Module" />
        <View style={styles.stack}>
          <NavRow icon="trophy" title="Collection" subtitle={`${summary.total} achievements · filters by category & rarity`} onPress={() => router.push('/achievements/collection')} />
          <NavRow icon="zap" title="Add achievement" subtitle="One XP reward per record — edits never re-award" onPress={() => router.push('/achievements/achievement-edit')} />
        </View>
        {history.length ? (
          <View style={styles.section}>
            <SectionHeader title="Recent history" subtitle="Domain events, separate from XP ledger" />
            <View style={styles.stack}>
              {history.slice(0, 4).map((e) => (
                <SystemCard key={e.id}>
                  <CardTitle>{e.title}</CardTitle>
                  <MutedText>{e.description}</MutedText>
                  <MutedText>{formatRelativeTime(e.createdAt)}</MutedText>
                </SystemCard>
              ))}
            </View>
          </View>
        ) : null}
        <MutedText>No locked achievements are shown — ASCEND never invents unlock conditions it cannot actually fulfil from your records.</MutedText>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, action: { marginTop: 16, minWidth: 220 } });

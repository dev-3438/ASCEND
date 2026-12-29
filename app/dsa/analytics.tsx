import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { contestRatingChange, getDsaSummary } from '@/services/dsaService';
import { formatDateTime } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { BarChart } from '@/features/academics/components/BarChart';
import { CardTitle, InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';

export default function DsaAnalyticsScreen() {
  const { theme } = useTheme();
  const problems = useDsaStore((s) => s.problems);
  const contests = useDsaStore((s) => s.contests);
  const sessions = useDsaStore((s) => s.sessions);
  const history = useDsaStore((s) => s.history);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const summary = useMemo(() => getDsaSummary(problems, contests, sessions), [problems, contests, sessions]);
  const color = theme.pathColors.dsa.main;
  const hasAny = problems.length > 0 || sessions.length > 0 || contests.length > 0;

  return (
    <AppScreen scroll>
      <AppHeader title="DSA Analytics" subtitle="Real records only — consistency from dates you logged" showBack />
      {!hasAny ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="chart" title="No DSA data yet" message="Solve and log problems, sessions or contests and every chart here will use those records." />
      ) : (
        <>
          <SectionHeader title="Monthly solved" />
          <SystemCard><BarChart data={summary.monthly.map((m) => ({ label: m.label, value: m.count }))} color={color} accessibilityLabel="Monthly solved problems" /></SystemCard>
          <View style={styles.section}>
            <SectionHeader title="Last 7 days activity" subtitle="Problems solved + sessions by date" />
            <SystemCard><BarChart data={summary.last7Days.map((m) => ({ label: m.label, value: m.count }))} color={theme.colors.accentCyan} accessibilityLabel="Last seven days activity" /></SystemCard>
          </View>
          <View style={styles.section}>
            <SectionHeader title="Difficulty breakdown" />
            <SystemCard>
              <InfoRow label="Easy solved" value={`${summary.byDifficultySolved.easy} / ${summary.byDifficultyTotal.easy}`} />
              <InfoRow label="Medium solved" value={`${summary.byDifficultySolved.medium} / ${summary.byDifficultyTotal.medium}`} />
              <InfoRow label="Hard solved" value={`${summary.byDifficultySolved.hard} / ${summary.byDifficultyTotal.hard}`} />
              <InfoRow label="Attempted only (not solved)" value={summary.attemptedOnly.toString()} />
              <InfoRow label="Unsolved" value={summary.unsolved.toString()} />
            </SystemCard>
          </View>
          <View style={styles.section}>
            <SectionHeader title="Topic & platform" />
            <SystemCard>
              {summary.byTopicSolved.length ? summary.byTopicSolved.map((t) => <InfoRow key={`t-${t.label}`} label={t.label} value={`${t.count} solved`} />) : <MutedText>No solved problems yet.</MutedText>}
              {summary.byPlatformSolved.length ? summary.byPlatformSolved.map((t) => <InfoRow key={`p-${t.label}`} label={`${t.label} (platform)`} value={`${t.count} solved`} />) : null}
            </SystemCard>
          </View>
          <View style={styles.section}>
            <SectionHeader title="Consistency & revision" />
            <SystemCard>
              <InfoRow label="Current streak" value={`${summary.currentStreak} day(s)`} />
              <InfoRow label="Longest streak" value={`${summary.longestStreak} day(s)`} />
              <InfoRow label="Sessions" value={`${summary.totalSessions} · ${summary.totalSessionMinutes} min`} />
              <InfoRow label="Session problems" value={`${summary.sessionProblemsSolved} solved / ${summary.sessionProblemsAttempted} attempted`} />
              <InfoRow label="Revisited problems" value={summary.revisited.toString()} />
              <InfoRow label="Total documented revisions" value={problems.reduce((s, p) => s + p.revisionCount, 0).toString()} />
            </SystemCard>
          </View>
          <View style={styles.section}>
            <SectionHeader title="Contest history" />
            <SystemCard>
              {contests.length ? [...contests].sort((a, b) => b.date.localeCompare(a.date)).map((c) => {
                const ch = contestRatingChange(c);
                return <InfoRow key={c.id} label={`${c.name} (${c.date})`} value={`${c.problemsSolved}/${c.problemsAttempted} solved${ch !== null ? ` · ${ch > 0 ? '+' : ''}${ch}` : ''}`} />;
              }) : <MutedText>No contests recorded.</MutedText>}
            </SystemCard>
          </View>
          {history.length ? (
            <View style={styles.section}>
              <SectionHeader title="Recent DSA history" subtitle="Domain events, separate from XP ledger" />
              <View style={styles.stack}>
                {history.slice(0, 6).map((e) => (
                  <SystemCard key={e.id}>
                    <CardTitle>{e.title}</CardTitle>
                    <MutedText>{e.description}</MutedText>
                    <MutedText>{formatDateTime(e.createdAt)}</MutedText>
                  </SystemCard>
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 } });

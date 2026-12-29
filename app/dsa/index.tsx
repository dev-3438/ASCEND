import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { getDsaSummary, isSolvedProblem } from '@/services/dsaService';
import { formatNumber } from '@/utils/progress';
import { formatRelativeTime } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { BarChart } from '@/features/academics/components/BarChart';
import { CardTitle, InfoRow, LoadingOrEmpty, MutedText, NavRow, PathXPInfo, StatCell, StatGrid } from '@/features/shared/components/ModuleUI';

export default function DsaDashboardScreen() {
  const { theme } = useTheme();
  const problems = useDsaStore((s) => s.problems);
  const contests = useDsaStore((s) => s.contests);
  const sessions = useDsaStore((s) => s.sessions);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const summary = useMemo(() => getDsaSummary(problems, contests, sessions), [problems, contests, sessions]);
  const color = theme.pathColors.dsa.main;
  const hasAny = problems.length > 0 || sessions.length > 0 || contests.length > 0;

  return (
    <AppScreen scroll>
      <AppHeader title="DSA" subtitle="Data structures & algorithms practice" showBack />
      <PathXPInfo pathId="dsa" />
      {!hasAny ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="code" title="No problems recorded" message="Add your first solved problem. Attempted and unsolved problems are tracked too, but only solved ones count as solved.">
          <View style={styles.action}><PrimaryButton title="Add first problem" onPress={() => router.push('/dsa/problem-edit')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <View style={styles.section}>
            <SectionHeader title="Practice overview" subtitle="From your problem, session and contest records" />
            <SystemCard>
              <StatGrid>
                <StatCell label="Problems solved" value={formatNumber(summary.solved)} caption={`${summary.totalProblems} tracked · ${summary.attemptedOnly} attempted only`} />
                <StatCell label="Easy / Medium / Hard" value={`${summary.byDifficultySolved.easy} / ${summary.byDifficultySolved.medium} / ${summary.byDifficultySolved.hard}`} caption="Solved by difficulty" />
                <StatCell label="Practice sessions" value={formatNumber(summary.totalSessions)} caption={`${formatNumber(summary.totalSessionMinutes)} minutes logged`} />
                <StatCell label="Streak" value={`${summary.currentStreak}d`} caption={`Longest ${summary.longestStreak}d · problems + sessions`} />
              </StatGrid>
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Monthly solved" subtitle="Last 6 months by date solved" />
            <SystemCard>
              <BarChart data={summary.monthly.map((m) => ({ label: m.label, value: m.count }))} color={color} accessibilityLabel="Problems solved per month chart" formatValue={(v) => String(v)} />
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="By topic & platform" />
            <SystemCard>
              {summary.byTopicSolved.slice(0, 6).map((t) => <InfoRow key={t.label} label={t.label} value={`${t.count} solved`} />)}
              {summary.byPlatformSolved.slice(0, 4).map((t) => <InfoRow key={t.label} label={t.label} value={`${t.count} solved`} />)}
              {summary.solved === 0 ? <MutedText>No solved problems yet — attempted ones are kept separate.</MutedText> : null}
            </SystemCard>
          </View>

          {summary.recentSolved.length > 0 ? (
            <View style={styles.section}>
              <SectionHeader title="Recent solved" actionLabel="View all" onActionPress={() => router.push('/dsa/problems')} />
              <View style={styles.stack}>
                {summary.recentSolved.slice(0, 4).map((p) => (
                  <SystemCard key={p.id}>
                    <CardTitle>{p.title}</CardTitle>
                    <MutedText>{`${p.platform} · ${p.difficulty} · ${p.topic}${p.dateSolved ? ` · ${p.dateSolved}` : ''}`}</MutedText>
                    <MutedText>{isSolvedProblem(p) ? 'Solved' : p.status}</MutedText>
                  </SystemCard>
                ))}
              </View>
            </View>
          ) : null}
        </>
      )}

      <View style={styles.section}>
        <SectionHeader title="Module" subtitle="Problems, topics, contests and sessions" />
        <View style={styles.stack}>
          <NavRow icon="code" title="Problems" subtitle={`${summary.solved} solved of ${summary.totalProblems} tracked`} onPress={() => router.push('/dsa/problems')} />
          <NavRow icon="target" title="Topic progress" subtitle="Solved by topic" onPress={() => router.push('/dsa/topics')} />
          <NavRow icon="trophy" title="Contests" subtitle={`${summary.totalContests} recorded`} onPress={() => router.push('/dsa/contests')} />
          <NavRow icon="clock" title="Practice sessions" subtitle={`${summary.totalSessions} sessions · ${formatNumber(summary.sessionProblemsSolved)} problems solved in sessions`} onPress={() => router.push('/dsa/sessions')} />
          <NavRow icon="chart" title="Analytics" subtitle="Monthly, weekly, difficulty and revision activity" onPress={() => router.push('/dsa/analytics')} />
        </View>
        <MutedText>{`Recent DSA history: ${formatRelativeTime(new Date().toISOString()) === 'Just now' ? 'see Analytics for detail' : ''}`}</MutedText>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  stack: { gap: 12 },
  action: { marginTop: 16, minWidth: 200 },
});

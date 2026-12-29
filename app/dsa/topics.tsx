import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { getDsaSummary } from '@/services/dsaService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';

export default function DsaTopicsScreen() {
  const { theme } = useTheme();
  const problems = useDsaStore((s) => s.problems);
  const contests = useDsaStore((s) => s.contests);
  const sessions = useDsaStore((s) => s.sessions);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const summary = useMemo(() => getDsaSummary(problems, contests, sessions), [problems, contests, sessions]);

  return (
    <AppScreen scroll>
      <AppHeader title="Topic Progress" subtitle="Solved vs tracked per topic — custom topics included" showBack />
      {summary.totalProblems === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="target" title="No topics yet" message="Topics appear here once you record problems. Presets cover arrays to mathematics — custom topics work too.">
          <View style={styles.action}><PrimaryButton title="Add a problem" onPress={() => router.push('/dsa/problem-edit')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SectionHeader title="By topic" />
          <SystemCard>
            {summary.byTopicTotal.map((t) => {
              const solved = summary.byTopicSolved.find((x) => x.label === t.label)?.count ?? 0;
              return (
                <View key={t.label} style={styles.topicRow}>
                  <InfoRow label={t.label} value={`${solved} / ${t.count} solved`} />
                  <ProgressBar progress={t.count ? solved / t.count : 0} color={theme.pathColors.dsa.main} accessibilityLabel={`${t.label} solved ratio`} />
                </View>
              );
            })}
          </SystemCard>
          <View style={styles.section}>
            <SectionHeader title="By platform (solved)" />
            <SystemCard>
              {summary.byPlatformSolved.length ? summary.byPlatformSolved.map((p) => <InfoRow key={p.label} label={p.label} value={`${p.count} solved`} />) : <MutedText>No solved problems yet.</MutedText>}
            </SystemCard>
          </View>
          <View style={styles.section}>
            <SectionHeader title="Difficulty (solved / tracked)" />
            <SystemCard>
              <InfoRow label="Easy" value={`${summary.byDifficultySolved.easy} / ${summary.byDifficultyTotal.easy}`} />
              <InfoRow label="Medium" value={`${summary.byDifficultySolved.medium} / ${summary.byDifficultyTotal.medium}`} />
              <InfoRow label="Hard" value={`${summary.byDifficultySolved.hard} / ${summary.byDifficultyTotal.hard}`} />
            </SystemCard>
          </View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, topicRow: { marginBottom: 14 }, action: { marginTop: 16, minWidth: 200 } });

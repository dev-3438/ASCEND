import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import type { DsaProblemStatus } from '@/types/dsa';
import { isSolvedProblem } from '@/services/dsaService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { CardTitle, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';

type Filter = 'all' | DsaProblemStatus;
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'solved', label: 'Solved' },
  { value: 'attempted', label: 'Attempted' }, { value: 'revisited', label: 'Revisited' }, { value: 'unsolved', label: 'Unsolved' },
];

export default function ProblemsScreen() {
  const { theme } = useTheme();
  const problems = useDsaStore((s) => s.problems);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const [filter, setFilter] = useState<Filter>('all');

  const visible = useMemo(() => {
    const list = filter === 'all' ? problems : problems.filter((p) => p.status === filter);
    return [...list].sort((a, b) => (b.dateSolved ?? b.updatedAt).localeCompare(a.dateSolved ?? a.updatedAt));
  }, [problems, filter]);

  return (
    <AppScreen scroll>
      <AppHeader title="Problems" subtitle="Attempted ≠ solved. Only solved/revisited count as solved." showBack />
      <OptionChips options={FILTERS} value={filter} onChange={setFilter} accessibilityLabel="Problem status filter" />
      {visible.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="code" title="No problems recorded" message={filter === 'all' ? 'Add your first problem — solved, attempted or unsolved, each is tracked separately.' : 'Nothing with this status yet.'}>
          <View style={styles.action}><PrimaryButton title="Add problem" onPress={() => router.push('/dsa/problem-edit')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SectionHeader title={`${visible.length} shown`} subtitle={`${problems.filter(isSolvedProblem).length} solved in total`} />
          <View style={styles.stack}>
            {visible.map((p) => (
              <Pressable key={p.id} onPress={() => router.push(`/dsa/problem?id=${p.id}`)} accessibilityRole="button" accessibilityLabel={`${p.title}, ${p.status}`}>
                <SystemCard>
                  <CardTitle>{p.title}</CardTitle>
                  <MutedText>{`${p.platform} · ${p.difficulty} · ${p.topic}${p.subtopic ? ` / ${p.subtopic}` : ''}`}</MutedText>
                  <MutedText>{`Status: ${p.status}${p.dateSolved ? ` · solved ${p.dateSolved}` : ''}${p.revisionCount ? ` · revisions ${p.revisionCount}` : ''}`}</MutedText>
                </SystemCard>
              </Pressable>
            ))}
          </View>
          <View style={styles.action}><PrimaryButton title="Add problem" onPress={() => router.push('/dsa/problem-edit')} /></View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ stack: { gap: 12 }, action: { marginTop: 16 } });

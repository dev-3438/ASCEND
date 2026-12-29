import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { MAX_REVISION_REWARDS_PER_PROBLEM } from '@/constants/dsa';
import { isSolvedProblem } from '@/services/dsaService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { ConfirmDeleteButton, ErrorList, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }

export default function ProblemDetailScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const problems = useDsaStore((s) => s.problems);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const recordRevision = useDsaStore((s) => s.recordRevision);
  const deleteProblem = useDsaStore((s) => s.deleteProblem);
  const [note, setNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const problem = id ? problems.find((p) => p.id === id) : undefined;
  if (!problem) {
    return (
      <AppScreen scroll>
        <AppHeader title="Problem" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="code" title="Problem not found" message="This problem may have been deleted. The deletion stays in DSA history.">
          <View style={styles.action}><PrimaryButton title="View problems" onPress={() => router.replace('/dsa/problems')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const onRevision = () => {
    setErrors([]); setNote(null);
    const r = recordRevision(problem.id);
    if (!r.ok) setErrors(r.errors);
    else setNote(problem.revisionCount + 1 <= MAX_REVISION_REWARDS_PER_PROBLEM ? 'Revision documented (+5 XP, capped per problem).' : 'Revision documented. Revision XP cap for this problem is reached — no further XP.');
  };

  return (
    <AppScreen scroll>
      <AppHeader title={problem.title} subtitle={`${problem.platform} · ${problem.difficulty} · ${problem.topic}`} showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      <SystemCard>
        <InfoRow label="Status" value={problem.status} />
        <InfoRow label="Solved?" value={isSolvedProblem(problem) ? 'Yes — counts as solved' : 'No — not counted as solved'} />
        <InfoRow label="Subtopic" value={problem.subtopic || '—'} />
        <InfoRow label="Date solved" value={problem.dateSolved ?? '—'} />
        <InfoRow label="Attempts" value={problem.attempts.toString()} />
        <InfoRow label="Time taken" value={problem.timeTakenMinutes !== null ? `${problem.timeTakenMinutes} min` : '—'} />
        <InfoRow label="Revisions" value={problem.revisionCount.toString()} />
        {problem.url ? <InfoRow label="URL" value={problem.url} /> : null}
        {problem.solutionReference ? <InfoRow label="Solution reference" value={problem.solutionReference} /> : null}
      </SystemCard>
      {problem.notes ? (
        <View style={styles.section}><SectionHeader title="Notes" /><MutedText>{problem.notes}</MutedText></View>
      ) : null}
      <View style={styles.section}>
        <SectionHeader title="Actions" />
        <View style={styles.stack}>
          <PrimaryButton title="Edit problem" onPress={() => router.push(`/dsa/problem-edit?id=${problem.id}`)} />
          <SecondaryButton title={`Log revision${isSolvedProblem(problem) ? ' · +5 XP (capped)' : ''}`} onPress={onRevision} />
        </View>
      </View>
      <ConfirmDeleteButton label={`Delete ${problem.title}`} onConfirm={() => { deleteProblem(problem.id); router.replace('/dsa/problems'); }} />
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, action: { marginTop: 16, minWidth: 200 } });

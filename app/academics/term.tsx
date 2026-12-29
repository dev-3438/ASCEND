import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { getActiveScheme, getEffectiveTermCalculation, subjectsForTerm } from '@/services/academicSelectors';
import { getSubjectCalculation } from '@/services/academicGradingService';
import type { TermInput } from '@/types/academic';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { SubjectCard } from '@/features/academics/components/SubjectCard';
import { ConfirmDeleteButton, ErrorList, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined {
  return (Array.isArray(raw) ? raw[0] : raw) || undefined;
}

export default function TermDetailScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const terms = useAcademicsStore((s) => s.terms);
  const subjects = useAcademicsStore((s) => s.subjects);
  const schemes = useAcademicsStore((s) => s.schemes);
  const activeSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const profile = useAcademicsStore((s) => s.profile);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  const updateTerm = useAcademicsStore((s) => s.updateTerm);
  const deleteTerm = useAcademicsStore((s) => s.deleteTerm);
  const recalculateTermResult = useAcademicsStore((s) => s.recalculateTermResult);
  const [note, setNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const term = id ? terms.find((t) => t.id === id) : undefined;
  const state = useMemo(() => ({ profile, terms, subjects, schemes, activeSchemeId }), [profile, terms, subjects, schemes, activeSchemeId]);
  const scheme = getActiveScheme(state);

  if (!term) {
    return (
      <AppScreen scroll>
        <AppHeader title="Term" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="Term not found" message="This term may have been deleted. Your academic history keeps a record of deletions.">
          <View style={styles.action}><PrimaryButton title="View all terms" onPress={() => router.replace('/academics/terms')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const own = subjectsForTerm(subjects, term.id);
  const calc = scheme ? getEffectiveTermCalculation(term, own, scheme) : null;
  const inputFor = (status: TermInput['status']): TermInput => ({
    name: term.name, academicYearLabel: term.academicYearLabel,
    termNumber: term.termNumber?.toString() ?? '', startDate: term.startDate ?? '', endDate: term.endDate ?? '', status,
  });
  const changeStatus = (status: TermInput['status']) => {
    setErrors([]); setNote(null);
    const r = updateTerm(term.id, inputFor(status));
    if (!r.ok) setErrors(Object.values(r.errors).filter(Boolean) as string[]);
    else setNote(status === 'completed' ? 'Term completed — its result snapshot is now final. Change the scheme or marks later and it will not silently change; use Recalculate explicitly.' : 'Term reopened/updated. Completion XP was reversed if it had been posted.');
  };

  return (
    <AppScreen scroll>
      <AppHeader title={term.name} subtitle={[term.academicYearLabel, term.status].filter(Boolean).join(' · ')} showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      <SystemCard>
        <InfoRow label="Status" value={term.status} />
        <InfoRow label="Academic year" value={term.academicYearLabel || '—'} />
        <InfoRow label="Term number" value={term.termNumber?.toString() ?? '—'} />
        <InfoRow label="Start date" value={term.startDate ?? '—'} />
        <InfoRow label="End date" value={term.endDate ?? '—'} />
        <InfoRow label="Result status" value={calc?.resultStatus ?? '—'} />
        <InfoRow label={scheme?.kind === 'grade-points' ? 'SGPA' : 'Term %'} value={calc ? (calc.sgpa !== null ? calc.sgpa.toString() : calc.percentage !== null ? `${calc.percentage}%` : 'Not calculable yet') : '—'} />
        <InfoRow label="Credits earned / attempted" value={calc ? `${calc.creditsEarned} / ${calc.creditsAttempted}` : '—'} />
        {term.resultSnapshot ? (
          <MutedText>Finalized snapshot{term.resultSnapshot ? ` · calculated ${term.resultSnapshot.calculatedAt.slice(0, 10)}` : ''}. Live edits do not change it until you recalculate.</MutedText>
        ) : null}
      </SystemCard>

      <View style={styles.section}>
        <SectionHeader title="Actions" subtitle="Completing snapshots the result with the active scheme" />
        <View style={styles.stack}>
          {term.status !== 'completed' ? (
            <PrimaryButton title="Mark term completed" onPress={() => changeStatus('completed')} accessibilityLabel="Mark term completed" />
          ) : (
            <>
              <SecondaryButton title="Reopen term (ongoing)" onPress={() => changeStatus('ongoing')} />
              <SecondaryButton title="Recalculate result with active scheme" onPress={() => { const ok = recalculateTermResult(term.id); setNote(ok ? 'Result recalculated explicitly with the active scheme.' : 'Recalculation failed — is a scheme configured?'); }} />
            </>
          )}
          <SecondaryButton title="Edit term" onPress={() => router.push(`/academics/term-edit?id=${term.id}`)} />
          <PrimaryButton title="Add subject" onPress={() => router.push(`/academics/subject-edit?termId=${term.id}`)} />
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title={`Subjects (${own.length})`} subtitle={scheme ? `Graded with ${scheme.name}` : 'Configure a grading scheme to calculate grades'} />
        {own.length === 0 ? (
          <MutedText>No subjects in this term yet. Add your first subject to start entering marks.</MutedText>
        ) : (
          <View style={styles.stack}>
            {own.map((subject) => (
              <SubjectCard
                key={subject.id}
                subject={subject}
                calculation={scheme ? getSubjectCalculation(subject, scheme) : { subjectId: subject.id, obtained: null, max: 0, percentage: null, rawPercentage: null, grade: null, gradePoints: null, pass: null, credits: subject.credits, complete: false, marksFinalized: subject.marksFinalized, errors: [] }}
                onPress={() => router.push(`/academics/subject?id=${subject.id}`)}
              />
            ))}
          </View>
        )}
      </View>

      <ConfirmDeleteButton
        label={`Delete ${term.name} and its subjects`}
        onConfirm={() => { deleteTerm(term.id); router.replace('/academics/terms'); }}
      />
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  stack: { gap: 12 },
  action: { marginTop: 16, minWidth: 200 },
});

import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { getActiveScheme } from '@/services/academicSelectors';
import { getSubjectCalculation } from '@/services/academicGradingService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { ConfirmDeleteButton, ErrorList, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }

export default function SubjectDetailScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const subjects = useAcademicsStore((s) => s.subjects);
  const terms = useAcademicsStore((s) => s.terms);
  const schemes = useAcademicsStore((s) => s.schemes);
  const activeSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const profile = useAcademicsStore((s) => s.profile);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  const setMarksFinalized = useAcademicsStore((s) => s.setMarksFinalized);
  const deleteSubject = useAcademicsStore((s) => s.deleteSubject);
  const [note, setNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const subject = id ? subjects.find((s) => s.id === id) : undefined;
  const state = useMemo(() => ({ profile, terms, subjects, schemes, activeSchemeId }), [profile, terms, subjects, schemes, activeSchemeId]);
  const scheme = getActiveScheme(state);

  if (!subject) {
    return (
      <AppScreen scroll>
        <AppHeader title="Subject" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="Subject not found" message="This subject may have been deleted. The deletion is preserved in academic history.">
          <View style={styles.action}><PrimaryButton title="View terms" onPress={() => router.replace('/academics/terms')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const calc = scheme ? getSubjectCalculation(subject, scheme) : null;
  const term = terms.find((t) => t.id === subject.termId);
  const finalize = (finalized: boolean) => {
    setErrors([]); setNote(null);
    const r = setMarksFinalized(subject.id, finalized);
    if (!r.ok) setErrors(r.errors);
    else setNote(finalized ? 'Marks finalized (+15 XP once). Editing marks later unfinalizes and reverses it.' : 'Marks unfinalized. The finalized-marks XP was reversed.');
  };

  return (
    <AppScreen scroll>
      <AppHeader title={subject.name} subtitle={[subject.code, subject.type, term?.name].filter(Boolean).join(' · ')} showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      <SystemCard>
        <InfoRow label="Credits" value={subject.credits.toString()} />
        <InfoRow label="Status" value={subject.status} />
        <InfoRow label="Repeat attempt" value={subject.isRepeatAttempt ? 'Yes' : 'No'} />
        <InfoRow label="Marks obtained" value={calc?.obtained !== null && calc?.obtained !== undefined ? `${calc.obtained} / ${calc.max}` : 'Incomplete — missing is never zero'} />
        <InfoRow label="Percentage" value={calc?.percentage !== null && calc?.percentage !== undefined ? `${calc.percentage}%` : '—'} />
        <InfoRow label="Grade" value={calc?.grade ?? '—'} />
        <InfoRow label="Grade points" value={calc?.gradePoints !== null && calc?.gradePoints !== undefined ? calc.gradePoints.toString() : '—'} />
        <InfoRow label="Pass" value={calc?.pass === null || calc?.pass === undefined ? '—' : calc.pass ? 'Pass' : 'Fail'} />
        <InfoRow label="Marks state" value={subject.marksFinalized ? 'Finalised' : 'Provisional'} />
      </SystemCard>

      <View style={styles.section}>
        <SectionHeader title="Assessment components" subtitle={scheme ? `Scheme: ${scheme.name}` : undefined} />
        <View style={styles.stack}>
          {subject.assessments.map((a) => (
            <SystemCard key={a.id}>
              <InfoRow label={a.name} value={a.obtainedMarks === null ? `Not entered / ${a.maxMarks}` : `${a.obtainedMarks} / ${a.maxMarks}`} />
              <MutedText>{[a.kind, a.weightage !== null ? `${a.weightage}% weightage` : null, a.date, a.status].filter(Boolean).join(' · ')}</MutedText>
            </SystemCard>
          ))}
          {subject.notes ? <MutedText>Notes: {subject.notes}</MutedText> : null}
          {calc && calc.errors.length > 0 ? <ErrorList errors={calc.errors} /> : null}
        </View>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Actions" />
        <View style={styles.stack}>
          <PrimaryButton title="Enter / edit marks" onPress={() => router.push(`/academics/marks?id=${subject.id}`)} />
          {subject.marksFinalized ? (
            <SecondaryButton title="Unfinalize marks" onPress={() => finalize(false)} />
          ) : (
            <SecondaryButton title="Finalize marks · +15 XP" onPress={() => finalize(true)} />
          )}
          <SecondaryButton title="Edit subject" onPress={() => router.push(`/academics/subject-edit?id=${subject.id}`)} />
        </View>
      </View>

      <ConfirmDeleteButton label={`Delete ${subject.name}`} onConfirm={() => { deleteSubject(subject.id); router.replace(`/academics/term?id=${subject.termId}`); }} />
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  stack: { gap: 12 },
  action: { marginTop: 16, minWidth: 200 },
});

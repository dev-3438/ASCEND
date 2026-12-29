import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import type { AssessmentInput, AssessmentKind, AssessmentStatus } from '@/types/academic';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, ErrorList, FieldLabel, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }

const KINDS: readonly { value: AssessmentKind; label: string }[] = [
  { value: 'internal', label: 'Internal' }, { value: 'external', label: 'External' },
  { value: 'practical', label: 'Practical' }, { value: 'assignment', label: 'Assignment' },
  { value: 'project', label: 'Project' }, { value: 'custom', label: 'Custom' },
];
const STATUS_OPTS: readonly { value: AssessmentStatus; label: string }[] = [
  { value: 'not-entered', label: 'Not entered' }, { value: 'entered', label: 'Entered' }, { value: 'final', label: 'Final' },
];

interface Draft extends AssessmentInput { key: string }

export default function MarksScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const subjects = useAcademicsStore((s) => s.subjects);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  const saveMarks = useAcademicsStore((s) => s.saveMarks);
  const addAssessmentComponent = useAcademicsStore((s) => s.addAssessmentComponent);
  const removeAssessmentComponent = useAcademicsStore((s) => s.removeAssessmentComponent);
  const setMarksFinalized = useAcademicsStore((s) => s.setMarksFinalized);

  const subject = id ? subjects.find((s) => s.id === id) : undefined;
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<AssessmentKind>('custom');
  const [newMax, setNewMax] = useState('20');
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated || !subject) return;
    initialised.current = true;
    setDrafts(subject.assessments.map((a) => ({
      key: a.id, id: a.id, name: a.name, kind: a.kind, maxMarks: a.maxMarks.toString(),
      obtainedMarks: a.obtainedMarks?.toString() ?? '', weightage: a.weightage?.toString() ?? '',
      date: a.date ?? '', status: a.status,
    })));
  }, [hasHydrated, subject]);

  if (!subject) {
    return (
      <AppScreen scroll>
        <AppHeader title="Marks" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="Subject not found" message="Pick a subject from a term to enter its marks.">
          <View style={styles.action}><PrimaryButton title="View terms" onPress={() => router.replace('/academics/terms')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const update = (key: string, patch: Partial<Draft>) =>
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const onSave = () => {
    setErrors([]); setNote(null);
    const r = saveMarks(subject.id, drafts.map(({ key: _key, ...rest }) => rest));
    if (!r.ok) setErrors(r.errors);
    else setNote('Marks saved. Re-entering identical marks awards no XP — only finalizing a complete subject does, once.');
  };

  const onFinalize = () => {
    setErrors([]); setNote(null);
    const r = setMarksFinalized(subject.id, true);
    if (!r.ok) setErrors(r.errors);
    else setNote('Marks finalized (+15 XP once).');
  };

  const onAddComponent = () => {
    const max = Number(newMax);
    const r = addAssessmentComponent(subject.id, { name: newName, kind: newKind, maxMarks: Number.isFinite(max) ? max : 0 });
    if (!r.ok) setErrors(r.errors);
    else { setErrors([]); setNote('Component added. Save marks to enter its score.'); initialised.current = false; setDrafts([]); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={`Marks — ${subject.name}`} subtitle="Leave obtained blank for not entered. Missing marks are never treated as zero." showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      {subject.marksFinalized ? (
        <MutedText>These marks are finalised. Saving changes here will unfinalize them (and reverse the finalize XP).</MutedText>
      ) : null}

      {drafts.map((d) => (
        <SystemCard key={d.key} style={styles.componentCard}>
          <FormField label="Component name" value={d.name} onChangeText={(v) => update(d.key, { name: v })} />
          <FieldLabel>Kind</FieldLabel>
          <OptionChips options={KINDS} value={d.kind} onChange={(v) => update(d.key, { kind: v })} accessibilityLabel={`${d.name} kind`} />
          <FormField label="Maximum marks *" value={d.maxMarks} onChangeText={(v) => update(d.key, { maxMarks: v })} keyboardType="decimal-pad" hint="Must be greater than 0." />
          <FormField label="Obtained marks" value={d.obtainedMarks} onChangeText={(v) => update(d.key, { obtainedMarks: v })} keyboardType="decimal-pad" hint="Blank = not entered yet (partial entry is fine)." />
          <FormField label="Weightage % (optional)" value={d.weightage} onChangeText={(v) => update(d.key, { weightage: v })} keyboardType="decimal-pad" />
          <FormField label="Date (YYYY-MM-DD, optional)" value={d.date} onChangeText={(v) => update(d.key, { date: v })} placeholder="2026-10-01" />
          <FieldLabel>Status</FieldLabel>
          <OptionChips options={STATUS_OPTS} value={d.status} onChange={(v) => update(d.key, { status: v })} accessibilityLabel={`${d.name} status`} />
          {d.id ? (
            <ConfirmDeleteButton label="Remove component" onConfirm={() => { removeAssessmentComponent(subject.id, d.id as string); initialised.current = false; setDrafts([]); }} />
          ) : null}
        </SystemCard>
      ))}

      <View style={styles.actions}>
        <PrimaryButton title="Save marks" onPress={onSave} accessibilityLabel="Save marks" />
      </View>
      <View style={styles.actions}>
        <SecondaryButton title={subject.marksFinalized ? 'Already finalized' : 'Finalize marks · +15 XP'} onPress={onFinalize} disabled={subject.marksFinalized} />
      </View>

      <SystemCard style={styles.addCard}>
        <FieldLabel>Add assessment component</FieldLabel>
        <FormField label="Component name" value={newName} onChangeText={setNewName} placeholder="e.g. Assignment 1, Surprise test" />
        <FieldLabel>Kind</FieldLabel>
        <OptionChips options={KINDS} value={newKind} onChange={setNewKind} accessibilityLabel="New component kind" />
        <FormField label="Maximum marks *" value={newMax} onChangeText={setNewMax} keyboardType="decimal-pad" />
        <PrimaryButton title="Add component" onPress={onAddComponent} />
      </SystemCard>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  componentCard: { marginBottom: 16 },
  addCard: { marginTop: 24 },
  actions: { marginTop: 12 },
  action: { marginTop: 16, minWidth: 200 },
});

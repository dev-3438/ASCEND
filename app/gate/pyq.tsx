import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { calcAccuracy, fmtPct } from '@/services/gateService';
import { toDateKey } from '@/utils/dates';
import type { GatePyqInput, PyqDifficulty } from '@/types/gate';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

const EMPTY: GatePyqInput = { year: '', subjectId: '', topicId: '', date: toDateKey(new Date()), attempted: '', correct: '', incorrect: '', difficulty: 'medium', notes: '' };
const DIFFS: readonly { value: PyqDifficulty; label: string }[] = [
  { value: 'easy', label: 'Easy' }, { value: 'medium', label: 'Medium' }, { value: 'hard', label: 'Hard' }, { value: 'mixed', label: 'Mixed' },
];

export default function GatePyqScreen() {
  const { theme } = useTheme();
  const pyqSessions = useGateStore((s) => s.pyqSessions);
  const subjects = useGateStore((s) => s.subjects);
  const topics = useGateStore((s) => s.topics);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createPyq = useGateStore((s) => s.createPyq);
  const updatePyq = useGateStore((s) => s.updatePyq);
  const deletePyq = useGateStore((s) => s.deletePyq);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GatePyqInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const set = (p: Partial<GatePyqInput>) => setDraft((d) => ({ ...d, ...p }));
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Subject';
  const topicName = (id: string | null) => (id ? topics.find((t) => t.id === id)?.name ?? 'Topic' : 'General');
  const ownTopics = useMemo(() => topics.filter((t) => t.subjectId === draft.subjectId), [topics, draft.subjectId]);

  const byYear = useMemo(() => {
    const map = new Map<number, number>();
    for (const p of pyqSessions) map.set(p.year, (map.get(p.year) ?? 0) + p.attempted);
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [pyqSessions]);

  const onSave = () => {
    setNote(null);
    const r = editingId ? updatePyq(editingId, draft) : createPyq(draft);
    setErrors(r.errors);
    if (r.ok) { setNote(editingId ? 'PYQ saved.' : 'PYQ session recorded (+25 XP once).'); setDraft(EMPTY); setEditingId(null); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="PYQs" subtitle="Previous-year questions by year, subject and topic" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={Object.values(errors).filter(Boolean) as string[]} />
      {pyqSessions.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="zap" title="No PYQ sessions yet" message="Record a previous-year question set with its year and counts." />
      ) : (
        <>
          <SectionHeader title={`${pyqSessions.length} sessions`} subtitle={`Accuracy ${fmtPct(calcAccuracy(pyqSessions.reduce((s, x) => s + x.correct, 0), pyqSessions.reduce((s, x) => s + x.attempted, 0)))}`} />
          {byYear.length ? (
            <SystemCard style={styles.yearCard}>
              {byYear.map(([y, n]) => <InfoRow key={y} label={String(y)} value={`${n} attempted`} />)}
            </SystemCard>
          ) : null}
          <View style={[styles.stack, styles.section]}>
            {[...pyqSessions].sort((a, b) => b.date.localeCompare(a.date)).map((p) => (
              <SystemCard key={p.id}>
                <InfoRow label={`${p.year} PYQs · ${p.date}`} value={`${p.correct}/${p.attempted} (${fmtPct(calcAccuracy(p.correct, p.attempted))})`} />
                <MutedText>{`${subjectName(p.subjectId)} · ${topicName(p.topicId)} · ${p.difficulty} · incorrect ${p.incorrect}`}</MutedText>
                <View style={styles.actions}><SecondaryButton title="Edit" onPress={() => { setEditingId(p.id); setDraft({ year: p.year.toString(), subjectId: p.subjectId, topicId: p.topicId ?? '', date: p.date, attempted: p.attempted.toString(), correct: p.correct.toString(), incorrect: p.incorrect.toString(), difficulty: p.difficulty, notes: p.notes }); setNote('Editing below.'); }} /></View>
                <ConfirmDeleteButton label="Delete PYQ session" onConfirm={() => deletePyq(p.id)} />
              </SystemCard>
            ))}
          </View>
        </>
      )}
      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>{editingId ? 'Edit PYQ session' : 'Record PYQ session'}</FieldLabel>
          <FormField label="PYQ year *" value={draft.year} onChangeText={(v) => set({ year: v })} error={errors.year} keyboardType="numeric" placeholder="2024" />
          <FieldLabel>Subject *</FieldLabel>
          {subjects.length ? <OptionChips options={subjects.map((s) => ({ value: s.id, label: s.name }))} value={draft.subjectId} onChange={(v) => set({ subjectId: v, topicId: '' })} accessibilityLabel="Subject" /> : <MutedText>Add a subject first.</MutedText>}
          {draft.subjectId ? (<><FieldLabel>Topic (optional)</FieldLabel><OptionChips options={[{ value: '', label: 'None' }, ...ownTopics.map((t) => ({ value: t.id, label: t.name }))]} value={draft.topicId} onChange={(v) => set({ topicId: v })} accessibilityLabel="Topic" /></>) : null}
          <FormField label="Date practiced (YYYY-MM-DD) *" value={draft.date} onChangeText={(v) => set({ date: v })} error={errors.date} />
          <FormField label="Attempted *" value={draft.attempted} onChangeText={(v) => set({ attempted: v })} error={errors.attempted} keyboardType="numeric" />
          <FormField label="Correct *" value={draft.correct} onChangeText={(v) => set({ correct: v })} error={errors.correct} keyboardType="numeric" />
          <FormField label="Incorrect *" value={draft.incorrect} onChangeText={(v) => set({ incorrect: v })} error={errors.incorrect} keyboardType="numeric" />
          <FieldLabel>Difficulty</FieldLabel>
          <OptionChips options={DIFFS} value={draft.difficulty} onChange={(v) => set({ difficulty: v })} accessibilityLabel="PYQ difficulty" />
          <FormField label="Notes" value={draft.notes} onChangeText={(v) => set({ notes: v })} multiline />
          <View style={styles.actions}><PrimaryButton title={editingId ? 'Save PYQ' : 'Record PYQ · +25 XP'} onPress={onSave} /></View>
          {editingId ? <View style={styles.actions}><SecondaryButton title="Cancel edit" onPress={() => { setEditingId(null); setDraft(EMPTY); }} /></View> : null}
        </SystemCard>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 }, yearCard: { marginTop: 12 } });

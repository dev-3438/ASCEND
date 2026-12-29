import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { calcAccuracy, fmtPct } from '@/services/gateService';
import { toDateKey } from '@/utils/dates';
import type { GateDppInput } from '@/types/gate';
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

const EMPTY: GateDppInput = { subjectId: '', topicId: '', date: toDateKey(new Date()), attempted: '', correct: '', incorrect: '', unattempted: '', notes: '' };

export default function GateDppScreen() {
  const { theme } = useTheme();
  const dppSessions = useGateStore((s) => s.dppSessions);
  const subjects = useGateStore((s) => s.subjects);
  const topics = useGateStore((s) => s.topics);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createDpp = useGateStore((s) => s.createDpp);
  const updateDpp = useGateStore((s) => s.updateDpp);
  const deleteDpp = useGateStore((s) => s.deleteDpp);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GateDppInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const set = (p: Partial<GateDppInput>) => setDraft((d) => ({ ...d, ...p }));
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Subject';
  const topicName = (id: string | null) => (id ? topics.find((t) => t.id === id)?.name ?? 'Topic' : 'General');
  const ownTopics = useMemo(() => topics.filter((t) => t.subjectId === draft.subjectId), [topics, draft.subjectId]);
  const liveAccuracy = calcAccuracy(Number(draft.correct) || 0, Number(draft.attempted) || 0);

  const onSave = () => {
    setNote(null);
    const r = editingId ? updateDpp(editingId, draft) : createDpp(draft);
    setErrors(r.errors);
    if (r.ok) { setNote(editingId ? 'DPP saved.' : 'DPP recorded (+20 XP once).'); setDraft(EMPTY); setEditingId(null); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="DPP Practice" subtitle="Daily practice problems — accuracy never divides by zero" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={Object.values(errors).filter(Boolean) as string[]} />
      {dppSessions.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="target" title="No DPP sessions yet" message="Record a daily practice set with attempted, correct, incorrect and unattempted counts." />
      ) : (
        <>
          <SectionHeader title={`${dppSessions.length} sessions`} subtitle={`Overall accuracy ${fmtPct(calcAccuracy(dppSessions.reduce((s, x) => s + x.correct, 0), dppSessions.reduce((s, x) => s + x.attempted, 0)))}`} />
          <View style={styles.stack}>
            {[...dppSessions].sort((a, b) => b.date.localeCompare(a.date)).map((d) => (
              <SystemCard key={d.id}>
                <InfoRow label={d.date} value={`${d.correct}/${d.attempted} correct (${fmtPct(calcAccuracy(d.correct, d.attempted))})`} />
                <MutedText>{`${subjectName(d.subjectId)} · ${topicName(d.topicId)} · incorrect ${d.incorrect} · unattempted ${d.unattempted}`}</MutedText>
                <View style={styles.actions}><SecondaryButton title="Edit" onPress={() => { setEditingId(d.id); setDraft({ subjectId: d.subjectId, topicId: d.topicId ?? '', date: d.date, attempted: d.attempted.toString(), correct: d.correct.toString(), incorrect: d.incorrect.toString(), unattempted: d.unattempted.toString(), notes: d.notes }); setNote('Editing below.'); }} /></View>
                <ConfirmDeleteButton label="Delete DPP session" onConfirm={() => deleteDpp(d.id)} />
              </SystemCard>
            ))}
          </View>
        </>
      )}
      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>{editingId ? 'Edit DPP session' : 'Record DPP session'}</FieldLabel>
          <FieldLabel>Subject *</FieldLabel>
          {subjects.length ? <OptionChips options={subjects.map((s) => ({ value: s.id, label: s.name }))} value={draft.subjectId} onChange={(v) => set({ subjectId: v, topicId: '' })} accessibilityLabel="Subject" /> : <MutedText>Add a subject first.</MutedText>}
          {draft.subjectId ? (<><FieldLabel>Topic (optional)</FieldLabel><OptionChips options={[{ value: '', label: 'None' }, ...ownTopics.map((t) => ({ value: t.id, label: t.name }))]} value={draft.topicId} onChange={(v) => set({ topicId: v })} accessibilityLabel="Topic" /></>) : null}
          <FormField label="Date (YYYY-MM-DD) *" value={draft.date} onChangeText={(v) => set({ date: v })} error={errors.date} />
          <FormField label="Attempted *" value={draft.attempted} onChangeText={(v) => set({ attempted: v })} error={errors.attempted} keyboardType="numeric" />
          <FormField label="Correct *" value={draft.correct} onChangeText={(v) => set({ correct: v })} error={errors.correct} keyboardType="numeric" />
          <FormField label="Incorrect *" value={draft.incorrect} onChangeText={(v) => set({ incorrect: v })} error={errors.incorrect} keyboardType="numeric" />
          <FormField label="Unattempted *" value={draft.unattempted} onChangeText={(v) => set({ unattempted: v })} error={errors.unattempted} keyboardType="numeric" />
          <MutedText>{`Live accuracy: ${fmtPct(liveAccuracy)} (correct ÷ attempted)`}</MutedText>
          <FormField label="Notes" value={draft.notes} onChangeText={(v) => set({ notes: v })} multiline />
          <View style={styles.actions}><PrimaryButton title={editingId ? 'Save DPP' : 'Record DPP · +20 XP'} onPress={onSave} /></View>
          {editingId ? <View style={styles.actions}><SecondaryButton title="Cancel edit" onPress={() => { setEditingId(null); setDraft(EMPTY); }} /></View> : null}
        </SystemCard>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 } });

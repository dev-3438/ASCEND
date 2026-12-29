import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { calcAccuracy, fmtPct, mockPercentage } from '@/services/gateService';
import { toDateKey } from '@/utils/dates';
import type { GateMockInput } from '@/types/gate';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

const EMPTY: GateMockInput = { name: '', date: toDateKey(new Date()), totalMarks: '100', marksObtained: '', attempted: '', correct: '', incorrect: '', unattempted: '', durationMinutes: '', notes: '' };

export default function GateMocksScreen() {
  const { theme } = useTheme();
  const mocks = useGateStore((s) => s.mocks);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createMock = useGateStore((s) => s.createMock);
  const updateMock = useGateStore((s) => s.updateMock);
  const deleteMock = useGateStore((s) => s.deleteMock);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GateMockInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const set = (p: Partial<GateMockInput>) => setDraft((d) => ({ ...d, ...p }));

  const pct = mockPercentage({ totalMarks: Number(draft.totalMarks) || 0, marksObtained: Number(draft.marksObtained) || 0 } as never);
  const acc = calcAccuracy(Number(draft.correct) || 0, Number(draft.attempted) || 0);

  const onSave = () => {
    setNote(null);
    const r = editingId ? updateMock(editingId, draft) : createMock(draft);
    setErrors(r.errors);
    if (r.ok) { setNote(editingId ? 'Mock saved.' : 'Mock recorded (+50 XP once). Scores are your records — they do not predict actual GATE results.'); setDraft(EMPTY); setEditingId(null); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Mock Tests" subtitle="Marks and accuracy from values you supply — no outcome predictions" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={Object.values(errors).filter(Boolean) as string[]} />
      {mocks.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="trophy" title="No mock tests yet" message="Record a full or sectional mock with total marks, marks obtained and question counts." />
      ) : (
        <>
          <SectionHeader title={`History (${mocks.length})`} />
          <View style={styles.stack}>
            {[...mocks].sort((a, b) => b.date.localeCompare(a.date)).map((m) => (
              <SystemCard key={m.id}>
                <InfoRow label={m.name} value={m.date} />
                <MutedText>{`${m.marksObtained}/${m.totalMarks} marks (${fmtPct(mockPercentage(m))}) · accuracy ${fmtPct(calcAccuracy(m.correct, m.attempted))} · ${m.correct}✓ ${m.incorrect}✗ ${m.unattempted} unattempted${m.durationMinutes ? ` · ${m.durationMinutes} min` : ''}`}</MutedText>
                {m.notes ? <MutedText>{m.notes}</MutedText> : null}
                <View style={styles.actions}><SecondaryButton title="Edit" onPress={() => { setEditingId(m.id); setDraft({ name: m.name, date: m.date, totalMarks: m.totalMarks.toString(), marksObtained: m.marksObtained.toString(), attempted: m.attempted.toString(), correct: m.correct.toString(), incorrect: m.incorrect.toString(), unattempted: m.unattempted.toString(), durationMinutes: m.durationMinutes.toString(), notes: m.notes }); setNote('Editing below.'); }} /></View>
                <ConfirmDeleteButton label="Delete mock test" onConfirm={() => deleteMock(m.id)} />
              </SystemCard>
            ))}
          </View>
        </>
      )}
      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>{editingId ? 'Edit mock test' : 'Record mock test'}</FieldLabel>
          <FormField label="Test name *" value={draft.name} onChangeText={(v) => set({ name: v })} error={errors.name} placeholder="e.g. Full Mock 12" />
          <FormField label="Date (YYYY-MM-DD) *" value={draft.date} onChangeText={(v) => set({ date: v })} error={errors.date} />
          <FormField label="Total marks *" value={draft.totalMarks} onChangeText={(v) => set({ totalMarks: v })} error={errors.totalMarks} keyboardType="decimal-pad" />
          <FormField label="Marks obtained *" value={draft.marksObtained} onChangeText={(v) => set({ marksObtained: v })} error={errors.marksObtained} keyboardType="decimal-pad" />
          <FormField label="Questions attempted *" value={draft.attempted} onChangeText={(v) => set({ attempted: v })} error={errors.attempted} keyboardType="numeric" />
          <FormField label="Correct answers *" value={draft.correct} onChangeText={(v) => set({ correct: v })} error={errors.correct} keyboardType="numeric" />
          <FormField label="Incorrect answers *" value={draft.incorrect} onChangeText={(v) => set({ incorrect: v })} error={errors.incorrect} keyboardType="numeric" />
          <FormField label="Unattempted *" value={draft.unattempted} onChangeText={(v) => set({ unattempted: v })} error={errors.unattempted} keyboardType="numeric" />
          <FormField label="Duration (minutes)" value={draft.durationMinutes} onChangeText={(v) => set({ durationMinutes: v })} error={errors.durationMinutes} keyboardType="numeric" />
          <MutedText>{`Live: ${fmtPct(pct)} of total marks · accuracy ${fmtPct(acc)}`}</MutedText>
          <FormField label="Notes" value={draft.notes} onChangeText={(v) => set({ notes: v })} multiline />
          <View style={styles.actions}><PrimaryButton title={editingId ? 'Save mock' : 'Record mock · +50 XP'} onPress={onSave} /></View>
          {editingId ? <View style={styles.actions}><SecondaryButton title="Cancel edit" onPress={() => { setEditingId(null); setDraft(EMPTY); }} /></View> : null}
        </SystemCard>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 } });

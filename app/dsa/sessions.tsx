import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { dateKeyToday } from '@/services/dsaService';
import type { SessionInput } from '@/types/dsa';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

const EMPTY: SessionInput = { date: dateKeyToday(), durationMinutes: '', topicsPracticed: '', problemsAttempted: '', problemsSolved: '', notes: '' };

export default function DsaSessionsScreen() {
  const { theme } = useTheme();
  const sessions = useDsaStore((s) => s.sessions);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const createSession = useDsaStore((s) => s.createSession);
  const updateSession = useDsaStore((s) => s.updateSession);
  const deleteSession = useDsaStore((s) => s.deleteSession);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<SessionInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const set = (patch: Partial<SessionInput>) => setDraft((d) => ({ ...d, ...patch }));

  const onSave = () => {
    setNote(null);
    const r = editingId ? updateSession(editingId, draft) : createSession(draft);
    setErrors(r.errors);
    if (r.ok) {
      setNote(editingId ? 'Session saved.' : 'Session logged (+10 XP once). Session counts are separate from problem records to avoid double-counting.');
      setDraft(EMPTY); setEditingId(null);
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Practice Sessions" subtitle="Session totals are separate from problem records (no double-counting)" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={Object.values(errors).filter(Boolean) as string[]} />
      {sessions.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="clock" title="No sessions logged" message="Log a practice session with duration and topics — it also feeds your streak." />
      ) : (
        <>
          <SectionHeader title={`${sessions.length} sessions`} />
          <View style={styles.stack}>
            {[...sessions].sort((a, b) => b.date.localeCompare(a.date)).map((s) => (
              <SystemCard key={s.id}>
                <InfoRow label={s.date} value={`${s.durationMinutes} min`} />
                <MutedText>{`${s.problemsSolved}/${s.problemsAttempted} solved${s.topicsPracticed.length ? ` · ${s.topicsPracticed.join(', ')}` : ''}`}</MutedText>
                {s.notes ? <MutedText>{s.notes}</MutedText> : null}
                <View style={styles.actions}>
                  <SecondaryButton title="Edit session" onPress={() => { setEditingId(s.id); setDraft({ date: s.date, durationMinutes: s.durationMinutes.toString(), topicsPracticed: s.topicsPracticed.join(', '), problemsAttempted: s.problemsAttempted.toString(), problemsSolved: s.problemsSolved.toString(), notes: s.notes }); setNote('Editing below.'); }} />
                </View>
                <ConfirmDeleteButton label="Delete session" onConfirm={() => deleteSession(s.id)} />
              </SystemCard>
            ))}
          </View>
        </>
      )}
      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>{editingId ? 'Edit session' : 'Log practice session'}</FieldLabel>
          <FormField label="Session date (YYYY-MM-DD) *" value={draft.date} onChangeText={(v) => set({ date: v })} error={errors.date} />
          <FormField label="Duration (minutes) *" value={draft.durationMinutes} onChangeText={(v) => set({ durationMinutes: v })} error={errors.durationMinutes} keyboardType="numeric" />
          <FormField label="Topics practiced (comma separated)" value={draft.topicsPracticed} onChangeText={(v) => set({ topicsPracticed: v })} placeholder="Arrays, Graphs" />
          <FormField label="Problems attempted *" value={draft.problemsAttempted} onChangeText={(v) => set({ problemsAttempted: v })} error={errors.problemsAttempted} keyboardType="numeric" />
          <FormField label="Problems solved in session *" value={draft.problemsSolved} onChangeText={(v) => set({ problemsSolved: v })} error={errors.problemsSolved} keyboardType="numeric" />
          <FormField label="Notes" value={draft.notes} onChangeText={(v) => set({ notes: v })} multiline />
          <View style={styles.actions}><PrimaryButton title={editingId ? 'Save session' : 'Log session · +10 XP'} onPress={onSave} /></View>
          {editingId ? <View style={styles.actions}><SecondaryButton title="Cancel edit" onPress={() => { setEditingId(null); setDraft(EMPTY); }} /></View> : null}
        </SystemCard>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 } });

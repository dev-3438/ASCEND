import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { toDateKey } from '@/utils/dates';
import type { GateLectureInput, LectureStatus } from '@/types/gate';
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

const EMPTY: GateLectureInput = { subjectId: '', topicId: '', title: '', instructor: '', durationMinutes: '', date: toDateKey(new Date()), status: 'completed', notes: '' };

export default function GateLecturesScreen() {
  const { theme } = useTheme();
  const lectures = useGateStore((s) => s.lectures);
  const subjects = useGateStore((s) => s.subjects);
  const topics = useGateStore((s) => s.topics);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createLecture = useGateStore((s) => s.createLecture);
  const updateLecture = useGateStore((s) => s.updateLecture);
  const deleteLecture = useGateStore((s) => s.deleteLecture);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<GateLectureInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const set = (p: Partial<GateLectureInput>) => setDraft((d) => ({ ...d, ...p }));
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Subject';
  const topicName = (id: string | null) => (id ? topics.find((t) => t.id === id)?.name ?? 'Topic' : 'General');
  const ownTopics = useMemo(() => topics.filter((t) => t.subjectId === draft.subjectId), [topics, draft.subjectId]);

  const onSave = () => {
    setNote(null);
    const r = editingId ? updateLecture(editingId, draft) : createLecture(draft);
    setErrors(r.errors);
    if (r.ok) { setNote(editingId ? 'Lecture saved.' : 'Lecture recorded. Completed lectures earn XP once.'); setDraft(EMPTY); setEditingId(null); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Lectures" subtitle="Opening a lecture earns nothing — completing it does, once" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={Object.values(errors).filter(Boolean) as string[]} />
      {lectures.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="clock" title="No lectures recorded" message="Record lessons from any resource — planned or completed — linked to a subject and optionally a topic." />
      ) : (
        <>
          <SectionHeader title={`${lectures.filter((l) => l.status === 'completed').length} completed · ${lectures.filter((l) => l.status === 'planned').length} planned`} />
          <View style={styles.stack}>
            {[...lectures].sort((a, b) => b.date.localeCompare(a.date)).map((l) => (
              <SystemCard key={l.id}>
                <InfoRow label={l.title} value={l.date} />
                <MutedText>{`${subjectName(l.subjectId)} · ${topicName(l.topicId)} · ${l.durationMinutes} min · ${l.status}${l.instructor ? ` · ${l.instructor}` : ''}`}</MutedText>
                <View style={styles.actionsRow}>
                  <SecondaryButton title="Edit" onPress={() => { setEditingId(l.id); setDraft({ subjectId: l.subjectId, topicId: l.topicId ?? '', title: l.title, instructor: l.instructor, durationMinutes: l.durationMinutes.toString(), date: l.date, status: l.status, notes: l.notes }); setNote('Editing below.'); }} />
                </View>
                <ConfirmDeleteButton label="Delete lecture" onConfirm={() => deleteLecture(l.id)} />
              </SystemCard>
            ))}
          </View>
        </>
      )}
      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>{editingId ? 'Edit lecture' : 'Record lecture'}</FieldLabel>
          <FieldLabel>Subject *</FieldLabel>
          {subjects.length ? <OptionChips options={subjects.map((s) => ({ value: s.id, label: s.name }))} value={draft.subjectId} onChange={(v) => set({ subjectId: v, topicId: '' })} accessibilityLabel="Subject" /> : <MutedText>Add a GATE subject first.</MutedText>}
          {draft.subjectId ? (
            <>
              <FieldLabel>Topic (optional)</FieldLabel>
              <OptionChips options={[{ value: '', label: 'None' }, ...ownTopics.map((t) => ({ value: t.id, label: t.name }))]} value={draft.topicId} onChange={(v) => set({ topicId: v })} accessibilityLabel="Topic" />
            </>
          ) : null}
          <FormField label="Lecture title *" value={draft.title} onChangeText={(v) => set({ title: v })} error={errors.title} />
          <FormField label="Instructor / source" value={draft.instructor} onChangeText={(v) => set({ instructor: v })} placeholder="Optional — any resource" />
          <FormField label="Duration (minutes) *" value={draft.durationMinutes} onChangeText={(v) => set({ durationMinutes: v })} error={errors.durationMinutes} keyboardType="numeric" />
          <FormField label="Date (YYYY-MM-DD) *" value={draft.date} onChangeText={(v) => set({ date: v })} error={errors.date} />
          <FieldLabel>Status</FieldLabel>
          <OptionChips options={[{ value: 'completed' as LectureStatus, label: 'Completed · +15 XP' }, { value: 'planned' as LectureStatus, label: 'Planned' }]} value={draft.status} onChange={(v) => set({ status: v })} accessibilityLabel="Lecture status" />
          <FormField label="Notes" value={draft.notes} onChangeText={(v) => set({ notes: v })} multiline />
          <View style={styles.actions}><PrimaryButton title={editingId ? 'Save lecture' : 'Record lecture'} onPress={onSave} /></View>
          {editingId ? <View style={styles.actions}><SecondaryButton title="Cancel edit" onPress={() => { setEditingId(null); setDraft(EMPTY); }} /></View> : null}
        </SystemCard>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 }, actionsRow: { marginTop: 10 } });

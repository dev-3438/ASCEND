import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import type { GatePriority, GateTopicStatus } from '@/types/gate';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, FieldLabel, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }
const STATUSES: readonly { value: GateTopicStatus; label: string }[] = [
  { value: 'not-started', label: 'Not started' }, { value: 'learning', label: 'Learning' },
  { value: 'practiced', label: 'Practiced' }, { value: 'revised', label: 'Revised' }, { value: 'assessed', label: 'Assessed' },
];
const PRIORITIES: readonly { value: GatePriority; label: string }[] = [
  { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' },
];

export default function GateTopicEditScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const topics = useGateStore((s) => s.topics);
  const subjects = useGateStore((s) => s.subjects);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const updateTopic = useGateStore((s) => s.updateTopic);
  const deleteTopic = useGateStore((s) => s.deleteTopic);

  const existing = id ? topics.find((t) => t.id === id) : undefined;
  const [subjectId, setSubjectId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<GatePriority>('medium');
  const [status, setStatus] = useState<GateTopicStatus>('not-started');
  const [estimatedHours, setEstimatedHours] = useState('');
  const [actualHours, setActualHours] = useState('');
  const [notes, setNotes] = useState('');
  const [completionDate, setCompletionDate] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated || !existing) return;
    initialised.current = true;
    setSubjectId(existing.subjectId); setName(existing.name); setDescription(existing.description);
    setPriority(existing.priority); setStatus(existing.status);
    setEstimatedHours(existing.estimatedHours.toString()); setActualHours(existing.actualHours.toString());
    setNotes(existing.notes); setCompletionDate(existing.completionDate ?? '');
  }, [hasHydrated, existing]);

  const onSave = () => {
    if (!existing) return;
    setNote(null);
    const r = updateTopic(existing.id, { subjectId, name, description, priority, status, estimatedHours, actualHours, notes, completionDate });
    setErrors(r.errors);
    if (r.ok) { setNote('Topic saved.'); router.back(); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Edit Topic" subtitle="Track progress separately from syllabus completion" showBack />
      <SuccessNote text={note} />
      {existing ? (
        <>
          <FieldLabel>Subject *</FieldLabel>
          {errors.subjectId ? <MutedText>{errors.subjectId}</MutedText> : null}
          <OptionChips options={subjects.map((s) => ({ value: s.id, label: s.name }))} value={subjectId} onChange={setSubjectId} accessibilityLabel="Subject" />
          <FormField label="Topic name *" value={name} onChangeText={setName} error={errors.name} />
          <FormField label="Description" value={description} onChangeText={setDescription} multiline />
          <FieldLabel>Priority</FieldLabel>
          <OptionChips options={PRIORITIES} value={priority} onChange={setPriority} accessibilityLabel="Priority" />
          <FieldLabel>Status</FieldLabel>
          <OptionChips options={STATUSES} value={status} onChange={setStatus} accessibilityLabel="Topic status" />
          <FormField label="Estimated hours" value={estimatedHours} onChangeText={setEstimatedHours} error={errors.estimatedHours} keyboardType="decimal-pad" />
          <FormField label="Actual hours" value={actualHours} onChangeText={setActualHours} error={errors.actualHours} keyboardType="decimal-pad" />
          <FormField label="Completion date (YYYY-MM-DD, optional)" value={completionDate} onChangeText={setCompletionDate} error={errors.completionDate} />
          <FormField label="Notes" value={notes} onChangeText={setNotes} multiline />
          <View style={styles.actions}><PrimaryButton title="Save topic" onPress={onSave} /></View>
          <View style={styles.actions}><SecondaryButton title="Cancel" onPress={() => router.back()} /></View>
          <ConfirmDeleteButton label={`Delete ${existing.name}`} onConfirm={() => { deleteTopic(existing.id); router.replace('/gate/subjects'); }} />
        </>
      ) : (
        <MutedText>Topic not found.</MutedText>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ actions: { marginTop: 12 } });

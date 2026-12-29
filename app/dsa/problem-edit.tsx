import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { DSA_PLATFORMS, DSA_TOPICS } from '@/constants/dsa';
import { dateKeyToday } from '@/services/dsaService';
import type { DsaDifficulty, DsaProblemStatus } from '@/types/dsa';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, FieldLabel, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }
const DIFFS: readonly { value: DsaDifficulty; label: string }[] = [
  { value: 'easy', label: 'Easy · 10 XP' }, { value: 'medium', label: 'Medium · 20 XP' }, { value: 'hard', label: 'Hard · 40 XP' },
];
const STATUSES: readonly { value: DsaProblemStatus; label: string }[] = [
  { value: 'solved', label: 'Solved' }, { value: 'attempted', label: 'Attempted' }, { value: 'revisited', label: 'Revisited' }, { value: 'unsolved', label: 'Unsolved' },
];

export default function ProblemEditScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const problems = useDsaStore((s) => s.problems);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const createProblem = useDsaStore((s) => s.createProblem);
  const updateProblem = useDsaStore((s) => s.updateProblem);
  const deleteProblem = useDsaStore((s) => s.deleteProblem);

  const existing = id ? problems.find((p) => p.id === id) : undefined;
  const [title, setTitle] = useState('');
  const [platform, setPlatform] = useState('LeetCode');
  const [url, setUrl] = useState('');
  const [difficulty, setDifficulty] = useState<DsaDifficulty>('easy');
  const [topic, setTopic] = useState('Arrays');
  const [subtopic, setSubtopic] = useState('');
  const [dateSolved, setDateSolved] = useState(dateKeyToday());
  const [timeTakenMinutes, setTimeTakenMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [solutionReference, setSolutionReference] = useState('');
  const [status, setStatus] = useState<DsaProblemStatus>('solved');
  const [attempts, setAttempts] = useState('1');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated || !existing) return;
    initialised.current = true;
    setTitle(existing.title); setPlatform(existing.platform); setUrl(existing.url ?? '');
    setDifficulty(existing.difficulty); setTopic(existing.topic); setSubtopic(existing.subtopic);
    setDateSolved(existing.dateSolved ?? ''); setTimeTakenMinutes(existing.timeTakenMinutes?.toString() ?? '');
    setNotes(existing.notes); setSolutionReference(existing.solutionReference); setStatus(existing.status);
    setAttempts(existing.attempts.toString());
  }, [hasHydrated, existing]);

  const onSave = () => {
    setNote(null);
    const input = { title, platform, url, difficulty, topic, subtopic, dateSolved, timeTakenMinutes, notes, solutionReference, status, attempts };
    const r = existing ? updateProblem(existing.id, input) : createProblem(input);
    setErrors(r.errors);
    if (r.ok) {
      setNote(existing ? 'Problem saved. Editing notes/details never awards XP again.' : 'Problem recorded.');
      router.back();
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={existing ? 'Edit Problem' : 'Add Problem'} subtitle="Duplicate title+platform or URL is blocked — one record, one solve reward" showBack />
      <SuccessNote text={note} />
      <FormField label="Problem title *" value={title} onChangeText={setTitle} error={errors.title} placeholder="e.g. Two Sum" />
      <FieldLabel>Platform *</FieldLabel>
      <OptionChips options={DSA_PLATFORMS.map((p) => ({ value: p, label: p }))} value={platform} onChange={setPlatform} accessibilityLabel="Platform presets" />
      <FormField label="Platform (custom allowed)" value={platform} onChangeText={setPlatform} error={errors.platform} hint="Pick a preset above or type your own platform name." />
      <FormField label="Problem URL" value={url} onChangeText={setUrl} error={errors.url} placeholder="https://…" />
      <FieldLabel>Difficulty</FieldLabel>
      <OptionChips options={DIFFS} value={difficulty} onChange={setDifficulty} accessibilityLabel="Difficulty" />
      <FieldLabel>Topic *</FieldLabel>
      <OptionChips options={DSA_TOPICS.map((t) => ({ value: t, label: t }))} value={topic} onChange={setTopic} accessibilityLabel="Topic presets" />
      <FormField label="Topic (custom allowed)" value={topic} onChangeText={setTopic} error={errors.topic} />
      <FormField label="Subtopic" value={subtopic} onChangeText={setSubtopic} placeholder="Optional" />
      <FormField label="Date solved (YYYY-MM-DD)" value={dateSolved} onChangeText={setDateSolved} error={errors.dateSolved} hint="Leave empty if not solved yet." placeholder={dateKeyToday()} />
      <FormField label="Time taken (minutes, optional)" value={timeTakenMinutes} onChangeText={setTimeTakenMinutes} error={errors.timeTakenMinutes} keyboardType="decimal-pad" />
      <FormField label="Attempts" value={attempts} onChangeText={setAttempts} error={errors.attempts} keyboardType="numeric" />
      <FieldLabel>Status</FieldLabel>
      <OptionChips options={STATUSES} value={status} onChange={setStatus} accessibilityLabel="Problem status" />
      <FormField label="Solution reference" value={solutionReference} onChangeText={setSolutionReference} placeholder="Optional link or note to your solution" />
      <FormField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Approach, mistakes, patterns…" />
      <View style={styles.actions}><PrimaryButton title={existing ? 'Save problem' : 'Add problem'} onPress={onSave} /></View>
      {existing ? (
        <>
          <View style={styles.actions}><SecondaryButton title="Cancel" onPress={() => router.back()} /></View>
          <ConfirmDeleteButton label={`Delete ${existing.title}`} onConfirm={() => { deleteProblem(existing.id); router.replace('/dsa/problems'); }} />
        </>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ actions: { marginTop: 12 } });

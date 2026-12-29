import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { GATE_PAPER_CATALOG } from '@/constants/gate';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, FieldLabel, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }

export default function GateSubjectEditScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const subjects = useGateStore((s) => s.subjects);
  const profile = useGateStore((s) => s.profile);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createSubject = useGateStore((s) => s.createSubject);
  const updateSubject = useGateStore((s) => s.updateSubject);
  const deleteSubject = useGateStore((s) => s.deleteSubject);

  const existing = id ? subjects.find((s) => s.id === id) : undefined;
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [paper, setPaper] = useState(profile?.paper ?? 'CS');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated) return;
    initialised.current = true;
    if (existing) { setName(existing.name); setCode(existing.code); setPaper(existing.paper); setDescription(existing.description); }
    else if (profile) setPaper(profile.paper);
  }, [hasHydrated, existing, profile]);

  const onSave = () => {
    setNote(null);
    const r = existing ? updateSubject(existing.id, { name, code, paper, description }) : createSubject({ name, code, paper, description });
    setErrors(r.errors);
    if (r.ok) { setNote('Subject saved.'); router.back(); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={existing ? 'Edit Subject' : 'Add Subject'} subtitle="Any GATE paper — subjects are fully customisable" showBack />
      <SuccessNote text={note} />
      <FormField label="Subject name *" value={name} onChangeText={setName} error={errors.name} placeholder="e.g. Operating Systems" />
      <FormField label="Code (optional)" value={code} onChangeText={setCode} placeholder="e.g. CS" />
      <FieldLabel>Paper *</FieldLabel>
      <OptionChips options={GATE_PAPER_CATALOG.map((c) => ({ value: c.code, label: c.code }))} value={paper} onChange={setPaper} accessibilityLabel="Paper presets" />
      <FormField label="Paper (custom allowed) *" value={paper} onChangeText={setPaper} error={errors.paper} />
      <FormField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Optional" />
      <View style={styles.actions}><PrimaryButton title={existing ? 'Save subject' : 'Add subject'} onPress={onSave} /></View>
      {existing ? (
        <>
          <View style={styles.actions}><SecondaryButton title="Cancel" onPress={() => router.back()} /></View>
          <ConfirmDeleteButton label={`Delete ${existing.name} and its topics`} onConfirm={() => { deleteSubject(existing.id); router.replace('/gate/subjects'); }} />
        </>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ actions: { marginTop: 12 } });

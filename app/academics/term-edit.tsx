import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import type { TermStatus } from '@/types/academic';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, FieldLabel, SuccessNote } from '@/features/shared/components/ModuleUI';

const STATUSES: readonly { value: TermStatus; label: string }[] = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
];

function paramId(raw: string | string[] | undefined): string | undefined {
  return (Array.isArray(raw) ? raw[0] : raw) || undefined;
}

export default function TermEditScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const terms = useAcademicsStore((s) => s.terms);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  const createTerm = useAcademicsStore((s) => s.createTerm);
  const updateTerm = useAcademicsStore((s) => s.updateTerm);
  const deleteTerm = useAcademicsStore((s) => s.deleteTerm);

  const existing = id ? terms.find((t) => t.id === id) : undefined;
  const [name, setName] = useState('');
  const [academicYearLabel, setAcademicYearLabel] = useState('');
  const [termNumber, setTermNumber] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<TermStatus>('ongoing');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated) return;
    initialised.current = true;
    if (existing) {
      setName(existing.name);
      setAcademicYearLabel(existing.academicYearLabel);
      setTermNumber(existing.termNumber?.toString() ?? '');
      setStartDate(existing.startDate ?? '');
      setEndDate(existing.endDate ?? '');
      setStatus(existing.status);
    }
  }, [hasHydrated, existing]);

  const onSave = () => {
    setSaved(null);
    const input = { name, academicYearLabel, termNumber, startDate, endDate, status };
    const result = existing ? updateTerm(existing.id, input) : createTerm(input);
    setErrors(result.errors);
    if (result.ok) {
      setSaved(existing ? 'Term saved.' : 'Term added.');
      if (!existing && 'termId' in result && result.termId) router.replace(`/academics/term?id=${result.termId}`);
      else router.back();
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={existing ? 'Edit Term' : 'Add Term'} subtitle="Past end dates never auto-complete a term — you choose the status" showBack />
      <SuccessNote text={saved} />
      <FormField label="Term name *" value={name} onChangeText={setName} error={errors.name} placeholder="e.g. Semester 3, Year 1, Term A" />
      <FormField label="Academic year" value={academicYearLabel} onChangeText={setAcademicYearLabel} placeholder="e.g. 2026-27" />
      <FormField label="Term number" value={termNumber} onChangeText={setTermNumber} error={errors.termNumber} keyboardType="numeric" hint="Optional ordering number (1, 2, 3…). Chronology uses it first." />
      <FormField label="Start date (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} error={errors.startDate} placeholder="2026-07-01" />
      <FormField label="End date (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate} error={errors.endDate} placeholder="2026-12-15" />
      <FieldLabel>Status</FieldLabel>
      <OptionChips options={STATUSES} value={status} onChange={setStatus} accessibilityLabel="Term status" />
      <View style={styles.actions}>
        <PrimaryButton title={existing ? 'Save term' : 'Add term'} onPress={onSave} />
      </View>
      {existing ? (
        <>
          <View style={styles.actions}>
            <SecondaryButton title="Cancel" onPress={() => router.back()} />
          </View>
          <ConfirmDeleteButton
            label={`Delete ${existing.name} and its subjects`}
            onConfirm={() => { deleteTerm(existing.id); router.replace('/academics/terms'); }}
          />
        </>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({ actions: { marginTop: 12 } });

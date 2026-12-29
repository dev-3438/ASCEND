import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { sortTerms } from '@/services/academicSelectors';
import type { SubjectStatus, SubjectType } from '@/types/academic';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, FieldLabel, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

const TYPES: readonly { value: SubjectType; label: string }[] = [
  { value: 'theory', label: 'Theory' }, { value: 'practical', label: 'Practical' },
  { value: 'lab', label: 'Lab' }, { value: 'project', label: 'Project' },
  { value: 'elective', label: 'Elective' }, { value: 'other', label: 'Other' },
];
const STATUSES: readonly { value: SubjectStatus; label: string }[] = [
  { value: 'not-started', label: 'Not started' }, { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' }, { value: 'failed', label: 'Failed' }, { value: 'withdrawn', label: 'Withdrawn' },
];
const YESNO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] as const;

function param(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <OptionChips options={YESNO} value={value ? 'yes' : 'no'} onChange={(v) => onChange(v === 'yes')} accessibilityLabel={label} />
    </View>
  );
}

export default function SubjectEditScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string; termId?: string }>();
  const id = param(params.id);
  const presetTermId = param(params.termId);
  const terms = useAcademicsStore((s) => s.terms);
  const subjects = useAcademicsStore((s) => s.subjects);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);
  const createSubject = useAcademicsStore((s) => s.createSubject);
  const updateSubject = useAcademicsStore((s) => s.updateSubject);
  const deleteSubject = useAcademicsStore((s) => s.deleteSubject);

  const existing = id ? subjects.find((s) => s.id === id) : undefined;
  const orderedTerms = sortTerms(terms);

  const [termId, setTermId] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [type, setType] = useState<SubjectType>('theory');
  const [credits, setCredits] = useState('4');
  const [status, setStatus] = useState<SubjectStatus>('ongoing');
  const [notes, setNotes] = useState('');
  const [isRepeatAttempt, setIsRepeatAttempt] = useState(false);
  const [includeInternal, setIncludeInternal] = useState(true);
  const [internalMax, setInternalMax] = useState('30');
  const [includeExternal, setIncludeExternal] = useState(true);
  const [externalMax, setExternalMax] = useState('70');
  const [includePractical, setIncludePractical] = useState(false);
  const [practicalMax, setPracticalMax] = useState('50');
  const [includeProject, setIncludeProject] = useState(false);
  const [projectMax, setProjectMax] = useState('100');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saved, setSaved] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated) return;
    initialised.current = true;
    if (existing) {
      setTermId(existing.termId); setName(existing.name); setCode(existing.code); setType(existing.type);
      setCredits(existing.credits.toString()); setStatus(existing.status); setNotes(existing.notes);
      setIsRepeatAttempt(existing.isRepeatAttempt);
      const byKind = (k: string) => existing.assessments.find((a) => a.kind === k);
      const internal = byKind('internal'); const external = byKind('external');
      const practical = byKind('practical'); const project = byKind('project');
      setIncludeInternal(!!internal); if (internal) setInternalMax(internal.maxMarks.toString());
      setIncludeExternal(!!external); if (external) setExternalMax(external.maxMarks.toString());
      setIncludePractical(!!practical); if (practical) setPracticalMax(practical.maxMarks.toString());
      setIncludeProject(!!project); if (project) setProjectMax(project.maxMarks.toString());
    } else {
      setTermId(presetTermId ?? orderedTerms[0]?.id ?? '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasHydrated]);

  const onSave = () => {
    setSaved(null);
    const input = {
      termId, name, code, type, credits, status, notes, isRepeatAttempt,
      includeInternal, internalMax, includeExternal, externalMax,
      includePractical, practicalMax, includeProject, projectMax,
    };
    const result = existing ? updateSubject(existing.id, input) : createSubject(input);
    setErrors(result.errors);
    if (result.ok) {
      setSaved(existing ? 'Subject saved. Editing never awards XP again.' : 'Subject added (+5 XP once).');
      if (!existing && 'subjectId' in result && result.subjectId) router.replace(`/academics/subject?id=${result.subjectId}`);
      else router.back();
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={existing ? 'Edit Subject' : 'Add Subject'} subtitle="Assessment maxima are configured here; marks are entered on the marks screen" showBack />
      <SuccessNote text={saved} />
      {orderedTerms.length === 0 ? (
        <MutedText>Add a term first, then subjects can belong to it.</MutedText>
      ) : null}
      <FieldLabel>Term *</FieldLabel>
      {errors.termId ? <MutedText>{errors.termId}</MutedText> : null}
      <OptionChips options={orderedTerms.map((t) => ({ value: t.id, label: t.name }))} value={termId} onChange={setTermId} accessibilityLabel="Term" />
      <FormField label="Subject name *" value={name} onChangeText={setName} error={errors.name} placeholder="e.g. Operating Systems" />
      <FormField label="Subject code" value={code} onChangeText={setCode} placeholder="e.g. CS301 (optional)" />
      <FieldLabel>Subject type</FieldLabel>
      <OptionChips options={TYPES} value={type} onChange={setType} accessibilityLabel="Subject type" />
      <FormField label="Credits *" value={credits} onChangeText={setCredits} error={errors.credits} keyboardType="decimal-pad" hint="Use 0 for a non-credit subject." />
      <FieldLabel>Status</FieldLabel>
      <OptionChips options={STATUSES} value={status} onChange={setStatus} accessibilityLabel="Subject status" />
      <Toggle label="Repeat / backlog attempt?" value={isRepeatAttempt} onChange={setIsRepeatAttempt} />
      <FormField label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Optional notes…" />

      <FieldLabel>Assessment components</FieldLabel>
      {errors.assessments ? <MutedText>{errors.assessments}</MutedText> : null}
      <Toggle label="Include internal assessment" value={includeInternal} onChange={setIncludeInternal} />
      {includeInternal ? <FormField label="Internal maximum *" value={internalMax} onChangeText={setInternalMax} error={errors.internalMax} keyboardType="decimal-pad" /> : null}
      <Toggle label="Include external examination" value={includeExternal} onChange={setIncludeExternal} />
      {includeExternal ? <FormField label="External maximum *" value={externalMax} onChangeText={setExternalMax} error={errors.externalMax} keyboardType="decimal-pad" /> : null}
      <Toggle label="Include practical" value={includePractical} onChange={setIncludePractical} />
      {includePractical ? <FormField label="Practical maximum *" value={practicalMax} onChangeText={setPracticalMax} error={errors.practicalMax} keyboardType="decimal-pad" /> : null}
      <Toggle label="Include project" value={includeProject} onChange={setIncludeProject} />
      {includeProject ? <FormField label="Project maximum *" value={projectMax} onChangeText={setProjectMax} error={errors.projectMax} keyboardType="decimal-pad" /> : null}
      <MutedText>Assignment and custom components already on this subject are preserved. Add more on the marks screen.</MutedText>

      <View style={styles.actions}>
        <PrimaryButton title={existing ? 'Save subject' : 'Add subject · +5 XP'} onPress={onSave} />
      </View>
      {existing ? (
        <>
          <View style={styles.actions}><SecondaryButton title="Cancel" onPress={() => router.back()} /></View>
          <ConfirmDeleteButton label={`Delete ${existing.name}`} onConfirm={() => { deleteSubject(existing.id); router.replace('/academics/terms'); }} />
        </>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({ actions: { marginTop: 12 } });

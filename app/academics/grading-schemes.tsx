import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import type { GradeBand, GradingScheme, GradingSchemeKind, RepeatPolicy, RoundingMode } from '@/types/academic';
import { createId } from '@/utils/id';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

interface BandDraft { key: string; label: string; minPercentage: string; maxPercentage: string; gradePoints: string; pass: 'yes' | 'no' }
const newBand = (b?: Partial<GradeBand>): BandDraft => ({
  key: createId('band'), label: b?.label ?? '', minPercentage: b?.minPercentage?.toString() ?? '0',
  maxPercentage: b?.maxPercentage?.toString() ?? '100', gradePoints: b?.gradePoints?.toString() ?? '',
  pass: b?.pass === false ? 'no' : 'yes',
});
const YESNO = [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] as const;

export default function GradingSchemesScreen() {
  const { theme } = useTheme();
  const schemes = useAcademicsStore((s) => s.schemes);
  const activeSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const saveGradingScheme = useAcademicsStore((s) => s.saveGradingScheme);
  const setActiveScheme = useAcademicsStore((s) => s.setActiveScheme);
  const deleteGradingScheme = useAcademicsStore((s) => s.deleteGradingScheme);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<GradingSchemeKind>('grade-points');
  const [roundingDecimals, setRoundingDecimals] = useState('2');
  const [roundingMode, setRoundingMode] = useState<RoundingMode>('half-up');
  const [multiplier, setMultiplier] = useState('9.5');
  const [offset, setOffset] = useState('0');
  const [includeFailed, setIncludeFailed] = useState<'yes' | 'no'>('yes');
  const [includeWithdrawn, setIncludeWithdrawn] = useState<'yes' | 'no'>('no');
  const [includeNonCredit, setIncludeNonCredit] = useState<'yes' | 'no'>('no');
  const [repeatPolicy, setRepeatPolicy] = useState<RepeatPolicy>('latest-only');
  const [bands, setBands] = useState<BandDraft[]>([newBand({ label: 'Pass', minPercentage: 0, maxPercentage: 100, gradePoints: 1, pass: true })]);
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const initialised = useRef(false);
  useEffect(() => { initialised.current = true; }, []);

  const startEdit = (s: GradingScheme) => {
    setEditingId(s.id); setName(s.name); setDescription(s.description); setKind(s.kind);
    setRoundingDecimals(s.roundingDecimals.toString()); setRoundingMode(s.roundingMode);
    setMultiplier(s.cgpaToPercentageMultiplier?.toString() ?? ''); setOffset(s.cgpaToPercentageOffset.toString());
    setIncludeFailed(s.rules.includeFailed ? 'yes' : 'no'); setIncludeWithdrawn(s.rules.includeWithdrawn ? 'yes' : 'no');
    setIncludeNonCredit(s.rules.includeNonCredit ? 'yes' : 'no'); setRepeatPolicy(s.rules.repeatPolicy);
    setBands(s.bands.map((b) => newBand(b))); setErrors([]); setNote(null);
  };
  const startNew = () => {
    setEditingId(null); setName(''); setDescription(''); setKind('grade-points');
    setRoundingDecimals('2'); setRoundingMode('half-up'); setMultiplier(''); setOffset('0');
    setIncludeFailed('yes'); setIncludeWithdrawn('no'); setIncludeNonCredit('no'); setRepeatPolicy('latest-only');
    setBands([newBand({ label: 'A', minPercentage: 80, maxPercentage: 100, gradePoints: 9, pass: true }), newBand({ label: 'F', minPercentage: 0, maxPercentage: 79, gradePoints: 0, pass: false })]);
    setErrors([]); setNote(null);
  };

  const multNum = multiplier.trim() === '' ? null : Number(multiplier);
  const onSave = () => {
    setErrors([]); setNote(null);
    const scheme: GradingScheme = {
      id: editingId ?? createId('scheme'), name: name.trim(), description: description.trim(), kind,
      bands: bands.map((b): GradeBand => ({
        label: b.label.trim(), minPercentage: Number(b.minPercentage) || 0, maxPercentage: Number(b.maxPercentage) || 0,
        gradePoints: b.gradePoints.trim() === '' ? null : Number(b.gradePoints), pass: b.pass === 'yes',
      })),
      roundingDecimals: Number(roundingDecimals), roundingMode,
      cgpaToPercentageMultiplier: multNum !== null && Number.isFinite(multNum) ? multNum : (multiplier.trim() === '' ? null : Number.NaN),
      cgpaToPercentageOffset: Number(offset) || 0,
      rules: { includeFailed: includeFailed === 'yes', includeWithdrawn: includeWithdrawn === 'yes', includeNonCredit: includeNonCredit === 'yes', repeatPolicy },
      isPreset: editingId ? (schemes.find((s) => s.id === editingId)?.isPreset ?? false) : false,
    };
    const r = saveGradingScheme(scheme);
    if (!r.ok) setErrors(r.errors);
    else setNote('Scheme saved. Finalized term snapshots keep their original scheme until you explicitly recalculate a term.');
  };

  const updateBand = (key: string, patch: Partial<BandDraft>) => setBands((p) => p.map((b) => (b.key === key ? { ...b, ...patch } : b)));

  return (
    <AppScreen scroll>
      <AppHeader title="Grading Schemes" subtitle="Configured per institution — presets are examples only, never assumed universal" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />

      <SectionHeader title="Your schemes" subtitle="Active scheme drives live calculations" />
      <View style={styles.stack}>
        {schemes.map((s) => (
          <SystemCard key={s.id}>
            <InfoRow label={s.name} value={s.id === activeSchemeId ? 'Active' : s.kind} />
            <MutedText>{s.description || 'No description.'}</MutedText>
            <MutedText>{`${s.bands.length} bands · rounding ${s.roundingDecimals}dp ${s.roundingMode}${s.cgpaToPercentageMultiplier !== null ? ` · CGPA×${s.cgpaToPercentageMultiplier}${s.cgpaToPercentageOffset ? `+${s.cgpaToPercentageOffset}` : ''} → %` : ' · no CGPA→% conversion'}`}</MutedText>
            <View style={styles.inlineActions}>
              {s.id !== activeSchemeId ? <SecondaryButton title="Activate" onPress={() => { setActiveScheme(s.id); setNote(`“${s.name}” is now active for live calculations.`); }} /> : null}
              <SecondaryButton title="Edit / duplicate values" onPress={() => startEdit(s)} />
            </View>
            {s.id !== activeSchemeId ? (
              <ConfirmDeleteButton label={`Delete ${s.name}`} onConfirm={() => { const r = deleteGradingScheme(s.id); if (!r.ok && r.error) setErrors([r.error]); else setNote('Scheme deleted.'); }} />
            ) : null}
          </SystemCard>
        ))}
      </View>

      <View style={styles.section}>
        <SectionHeader title={editingId ? 'Edit scheme' : 'Create scheme'} subtitle="Editing a preset here updates your copy — snapshots stay untouched" />
        <View style={styles.inlineActions}>
          <SecondaryButton title="New scheme" onPress={startNew} />
          {editingId ? <SecondaryButton title="Duplicate as new" onPress={() => { setEditingId(null); setNote('Editing a copy — give it a new name and save to create a new scheme.'); setName(`${name} (copy)`); }} /> : null}
        </View>
        <FormField label="Scheme name *" value={name} onChangeText={setName} placeholder="e.g. My University 2026 grading" />
        <FormField label="Description" value={description} onChangeText={setDescription} multiline placeholder="Where this scheme comes from…" />
        <FieldLabel>Kind</FieldLabel>
        <OptionChips options={[{ value: 'grade-points' as const, label: 'Grade points (SGPA/CGPA)' }, { value: 'percentage' as const, label: 'Percentage only' }]} value={kind} onChange={setKind} accessibilityLabel="Scheme kind" />
        <FormField label="Rounding decimal places" value={roundingDecimals} onChangeText={setRoundingDecimals} keyboardType="numeric" hint="0–4. Applied after calculation, per your institution." />
        <FieldLabel>Rounding mode</FieldLabel>
        <OptionChips options={[{ value: 'half-up' as const, label: 'Half-up' }, { value: 'truncate' as const, label: 'Truncate' }, { value: 'ceiling' as const, label: 'Ceiling' }]} value={roundingMode} onChange={setRoundingMode} accessibilityLabel="Rounding mode" />
        <FormField label="CGPA → percentage multiplier (optional)" value={multiplier} onChangeText={setMultiplier} keyboardType="decimal-pad" hint="Leave empty for no conversion. Never assume ×9.5 unless your institution says so." />
        <FormField label="CGPA → percentage offset" value={offset} onChangeText={setOffset} keyboardType="decimal-pad" placeholder="0" />
        <FieldLabel>Include failed subjects in SGPA/CGPA?</FieldLabel>
        <OptionChips options={YESNO} value={includeFailed} onChange={setIncludeFailed} accessibilityLabel="Include failed" />
        <FieldLabel>Include withdrawn subjects?</FieldLabel>
        <OptionChips options={YESNO} value={includeWithdrawn} onChange={setIncludeWithdrawn} accessibilityLabel="Include withdrawn" />
        <FieldLabel>Include non-credit (0-credit) subjects?</FieldLabel>
        <OptionChips options={YESNO} value={includeNonCredit} onChange={setIncludeNonCredit} accessibilityLabel="Include non credit" />
        <FieldLabel>Repeated subjects</FieldLabel>
        <OptionChips options={[{ value: 'latest-only' as const, label: 'Latest only' }, { value: 'best-only' as const, label: 'Best only' }, { value: 'all-attempts' as const, label: 'All attempts' }]} value={repeatPolicy} onChange={setRepeatPolicy} accessibilityLabel="Repeat policy" />

        <FieldLabel>Grade bands</FieldLabel>
        <MutedText>One band must start at 0%. Grade lookup uses thresholds: the band with the highest minimum ≤ percentage applies.</MutedText>
        {bands.map((b) => (
          <SystemCard key={b.key} style={styles.bandCard}>
            <FormField label="Grade label" value={b.label} onChangeText={(v) => updateBand(b.key, { label: v })} placeholder="O, A+, Pass…" />
            <FormField label="Minimum %" value={b.minPercentage} onChangeText={(v) => updateBand(b.key, { minPercentage: v })} keyboardType="decimal-pad" />
            <FormField label="Maximum % (display)" value={b.maxPercentage} onChangeText={(v) => updateBand(b.key, { maxPercentage: v })} keyboardType="decimal-pad" />
            <FormField label="Grade points (blank for % schemes)" value={b.gradePoints} onChangeText={(v) => updateBand(b.key, { gradePoints: v })} keyboardType="decimal-pad" />
            <FieldLabel>Pass band?</FieldLabel>
            <OptionChips options={YESNO} value={b.pass} onChange={(v) => updateBand(b.key, { pass: v })} accessibilityLabel={`Band ${b.label} pass`} />
            <SecondaryButton title="Remove band" onPress={() => setBands((p) => p.filter((x) => x.key !== b.key))} />
          </SystemCard>
        ))}
        <View style={styles.actions}><SecondaryButton title="Add band" onPress={() => setBands((p) => [...p, newBand()])} /></View>
        <View style={styles.actions}>
          <PrimaryButton title={editingId ? 'Save scheme' : 'Create scheme'} onPress={onSave} />
        </View>
      </View>
      <View style={styles.actions}><SecondaryButton title="Back to dashboard" onPress={() => router.push('/academics')} /></View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  section: { marginTop: 28 },
  inlineActions: { gap: 10, marginTop: 12 },
  bandCard: { marginBottom: 14 },
  actions: { marginTop: 12 },
});

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import { useDsaStore } from '@/stores/dsaStore';
import { DSA_PLATFORMS } from '@/constants/dsa';
import { contestRatingChange, dateKeyToday } from '@/services/dsaService';
import type { ContestInput } from '@/types/dsa';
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

const EMPTY: ContestInput = { name: '', platform: 'LeetCode', date: dateKeyToday(), problemsAttempted: '', problemsSolved: '', rank: '', ratingBefore: '', ratingAfter: '', notes: '' };

export default function DsaContestsScreen() {
  const { theme } = useTheme();
  const contests = useDsaStore((s) => s.contests);
  const hasHydrated = useDsaStore((s) => s.hasHydrated);
  const createContest = useDsaStore((s) => s.createContest);
  const updateContest = useDsaStore((s) => s.updateContest);
  const deleteContest = useDsaStore((s) => s.deleteContest);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ContestInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const set = (patch: Partial<ContestInput>) => setDraft((d) => ({ ...d, ...patch }));

  const onSave = () => {
    setNote(null);
    const r = editingId ? updateContest(editingId, draft) : createContest(draft);
    setErrors(r.errors);
    if (r.ok) {
      setNote(editingId ? 'Contest saved. Editing never awards XP again.' : 'Contest recorded (+25 XP once).');
      setDraft(EMPTY); setEditingId(null);
    }
  };
  const startEdit = (c: (typeof contests)[number]) => {
    setEditingId(c.id);
    setDraft({ name: c.name, platform: c.platform, date: c.date, problemsAttempted: c.problemsAttempted.toString(), problemsSolved: c.problemsSolved.toString(), rank: c.rank?.toString() ?? '', ratingBefore: c.ratingBefore?.toString() ?? '', ratingAfter: c.ratingAfter?.toString() ?? '', notes: c.notes });
    setNote('Editing below — save to update.');
  };

  const form = (
    <SystemCard>
      <FieldLabel>{editingId ? 'Edit contest' : 'Record contest'}</FieldLabel>
      <FormField label="Contest name *" value={draft.name} onChangeText={(v) => set({ name: v })} error={errors.name} />
      <FieldLabel>Platform *</FieldLabel>
      <OptionChips options={DSA_PLATFORMS.map((p) => ({ value: p, label: p }))} value={draft.platform} onChange={(v) => set({ platform: v })} accessibilityLabel="Contest platform" />
      <FormField label="Platform (custom allowed)" value={draft.platform} onChangeText={(v) => set({ platform: v })} error={errors.platform} />
      <FormField label="Date (YYYY-MM-DD) *" value={draft.date} onChangeText={(v) => set({ date: v })} error={errors.date} />
      <FormField label="Problems attempted *" value={draft.problemsAttempted} onChangeText={(v) => set({ problemsAttempted: v })} error={errors.problemsAttempted} keyboardType="numeric" />
      <FormField label="Problems solved *" value={draft.problemsSolved} onChangeText={(v) => set({ problemsSolved: v })} error={errors.problemsSolved} keyboardType="numeric" />
      <FormField label="Rank (optional)" value={draft.rank} onChangeText={(v) => set({ rank: v })} error={errors.rank} keyboardType="numeric" />
      <FormField label="Rating before (optional)" value={draft.ratingBefore} onChangeText={(v) => set({ ratingBefore: v })} error={errors.ratingBefore} keyboardType="decimal-pad" />
      <FormField label="Rating after (optional)" value={draft.ratingAfter} onChangeText={(v) => set({ ratingAfter: v })} error={errors.ratingAfter} keyboardType="decimal-pad" hint="Rating change is calculated only when both ratings are supplied — never fabricated." />
      <FormField label="Notes" value={draft.notes} onChangeText={(v) => set({ notes: v })} multiline />
      <View style={styles.actions}><PrimaryButton title={editingId ? 'Save contest' : 'Record contest · +25 XP'} onPress={onSave} /></View>
      {editingId ? <View style={styles.actions}><SecondaryButton title="Cancel edit" onPress={() => { setEditingId(null); setDraft(EMPTY); }} /></View> : null}
    </SystemCard>
  );

  return (
    <AppScreen scroll>
      <AppHeader title="Contests" subtitle="Rating change only from ratings you supply" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={Object.values(errors).filter(Boolean) as string[]} />
      {contests.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="trophy" title="No contests recorded" message="Record a contest you actually attempted — rank and ratings stay blank unless you know them." />
      ) : (
        <>
          <SectionHeader title={`${contests.length} contests`} />
          <View style={styles.stack}>
            {[...contests].sort((a, b) => b.date.localeCompare(a.date)).map((c) => {
              const change = contestRatingChange(c);
              return (
                <SystemCard key={c.id}>
                  <InfoRow label={c.name} value={c.date} />
                  <MutedText>{`${c.platform} · ${c.problemsSolved}/${c.problemsAttempted} solved${c.rank !== null ? ` · rank ${c.rank}` : ''}`}</MutedText>
                  <MutedText>{change !== null ? `Rating ${c.ratingBefore} → ${c.ratingAfter} (${change > 0 ? '+' : ''}${change})` : 'Rating change not calculable (ratings incomplete)'}</MutedText>
                  {c.notes ? <MutedText>{c.notes}</MutedText> : null}
                  <View style={styles.actions}><SecondaryButton title="Edit contest" onPress={() => startEdit(c)} /></View>
                  <ConfirmDeleteButton label="Delete contest" onConfirm={() => deleteContest(c.id)} />
                </SystemCard>
              );
            })}
          </View>
        </>
      )}
      <View style={styles.section}>{form}</View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 } });

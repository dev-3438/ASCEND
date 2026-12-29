import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { GATE_PAPER_CATALOG } from '@/constants/gate';
import type { SyllabusRule } from '@/types/gate';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { FieldLabel, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

export default function GateProfileScreen() {
  const { theme } = useTheme();
  const profile = useGateStore((s) => s.profile);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const saveProfile = useGateStore((s) => s.saveProfile);
  const addCatalogueSubjects = useGateStore((s) => s.addCatalogueSubjects);

  const [examYear, setExamYear] = useState('');
  const [paper, setPaper] = useState('CS');
  const [preparationStartDate, setPreparationStartDate] = useState('');
  const [targetScore, setTargetScore] = useState('');
  const [targetRank, setTargetRank] = useState('');
  const [dailyGoal, setDailyGoal] = useState('');
  const [weeklyGoal, setWeeklyGoal] = useState('');
  const [syllabusRule, setSyllabusRule] = useState<SyllabusRule>('assessed-only');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated || !profile) return;
    initialised.current = true;
    setExamYear(profile.examYear?.toString() ?? ''); setPaper(profile.paper);
    setPreparationStartDate(profile.preparationStartDate ?? '');
    setTargetScore(profile.targetScore?.toString() ?? ''); setTargetRank(profile.targetRank?.toString() ?? '');
    setDailyGoal(profile.dailyStudyGoalMinutes?.toString() ?? ''); setWeeklyGoal(profile.weeklyStudyGoalMinutes?.toString() ?? '');
    setSyllabusRule(profile.syllabusRule);
  }, [hasHydrated, profile]);

  const onSave = () => {
    setNote(null);
    const r = saveProfile({ examYear, paper, preparationStartDate, targetScore, targetRank, dailyStudyGoalMinutes: dailyGoal, weeklyStudyGoalMinutes: weeklyGoal, syllabusRule });
    setErrors(r.errors);
    if (r.ok) setNote('GATE profile saved.');
  };

  const onImportCatalogue = () => {
    const n = addCatalogueSubjects(paper);
    setNote(n > 0 ? `Added ${n} starter subjects for ${paper.trim().toUpperCase()}. Edit or delete any of them.` : `No new subjects for “${paper}” — either already added or no starter catalogue for this custom paper. Add subjects manually.`);
  };

  return (
    <AppScreen scroll>
      <AppHeader title="GATE Profile" subtitle="Any paper — not CSE-only. Catalogues are editable starters." showBack />
      <SuccessNote text={note} />
      <FieldLabel>GATE paper *</FieldLabel>
      <OptionChips options={GATE_PAPER_CATALOG.map((c) => ({ value: c.code, label: `${c.code} — ${c.name}` }))} value={paper} onChange={setPaper} accessibilityLabel="GATE paper presets" />
      <FormField label="Paper (custom allowed) *" value={paper} onChangeText={setPaper} error={errors.paper} hint="Any code/name works, e.g. CS, EC, PH, or your own." />
      <FormField label="Exam year" value={examYear} onChangeText={setExamYear} error={errors.examYear} keyboardType="numeric" placeholder="2027" />
      <FormField label="Preparation start date (YYYY-MM-DD)" value={preparationStartDate} onChangeText={setPreparationStartDate} error={errors.preparationStartDate} />
      <FormField label="Target score (optional)" value={targetScore} onChangeText={setTargetScore} error={errors.targetScore} keyboardType="decimal-pad" />
      <FormField label="Target rank (optional)" value={targetRank} onChangeText={setTargetRank} error={errors.targetRank} keyboardType="numeric" />
      <FormField label="Daily study goal (minutes)" value={dailyGoal} onChangeText={setDailyGoal} error={errors.dailyStudyGoalMinutes} keyboardType="numeric" />
      <FormField label="Weekly study goal (minutes)" value={weeklyGoal} onChangeText={setWeeklyGoal} error={errors.weeklyStudyGoalMinutes} keyboardType="numeric" />
      <FieldLabel>Syllabus completion rule</FieldLabel>
      <OptionChips
        options={[
          { value: 'assessed-only' as const, label: 'Assessed topics = 100%' },
          { value: 'staged-credit' as const, label: 'Staged credit' },
        ]}
        value={syllabusRule} onChange={setSyllabusRule} accessibilityLabel="Syllabus completion rule"
      />
      <MutedText>Assessed-only: only Assessed topics count. Staged credit: Learning 25%, Practiced 60%, Revised 85%, Assessed 100% — Learning never counts as fully complete under either rule.</MutedText>
      <View style={styles.actions}>
        <PrimaryButton title={profile ? 'Save profile' : 'Save GATE profile'} onPress={onSave} />
      </View>
      <View style={styles.actions}>
        <PrimaryButton title={`Add starter subjects for ${paper.trim().toUpperCase() || 'paper'}`} onPress={onImportCatalogue} />
      </View>
      <View style={styles.actions}>
        <PrimaryButton title="Go to subjects" onPress={() => router.push('/gate/subjects')} />
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ actions: { marginTop: 12 } });

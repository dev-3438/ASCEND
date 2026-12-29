import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { ObjectiveType, Quest, QuestDifficulty } from '@/types/gamification';
import type { PathId } from '@/types/progression';
import { PATH_META, PATH_ORDER } from '@/constants/paths';
import { PERSONAL_QUEST_REWARDS } from '@/constants/gamification';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { FieldLabel } from '@/features/shared/components/ModuleUI';
import { OBJECTIVE_LABELS } from '@/features/quests/components/QuestPanels';

const OBJECTIVE_OPTIONS: readonly ObjectiveType[] = [
  'SOLVE_DSA_PROBLEMS', 'COMPLETE_STUDY_SESSIONS', 'COMPLETE_LECTURES', 'COMPLETE_DPP',
  'SOLVE_PYQ', 'COMPLETE_MOCK_TESTS', 'COMPLETE_TOPICS', 'COMPLETE_SUBJECTS',
  'ADD_ACHIEVEMENTS', 'EARN_XP', 'COUNT_ACTIVITIES', 'CUSTOM_VALIDATED_OBJECTIVE',
];

const DIFFICULTY_OPTIONS: readonly { value: QuestDifficulty; label: string }[] = [
  { value: 'easy', label: `Easy · ${PERSONAL_QUEST_REWARDS.easy} XP` },
  { value: 'medium', label: `Medium · ${PERSONAL_QUEST_REWARDS.medium} XP` },
  { value: 'hard', label: `Hard · ${PERSONAL_QUEST_REWARDS.hard} XP` },
];

interface QuestFormProps {
  initial?: Quest | null;
  submitLabel: string;
  onSubmit: (values: {
    title: string; description: string; objectiveType: ObjectiveType;
    pathId: PathId | null; target: number; difficulty: QuestDifficulty;
  }) => { ok: boolean; error: string | null };
  onCancel: () => void;
}

export function QuestForm({ initial, submitLabel, onSubmit, onCancel }: QuestFormProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [objectiveType, setObjectiveType] = useState<ObjectiveType>(initial?.objectiveType ?? 'SOLVE_DSA_PROBLEMS');
  const [pathId, setPathId] = useState<string>(initial?.pathId ?? 'none');
  const [target, setTarget] = useState(initial ? String(initial.target) : '5');
  const [difficulty, setDifficulty] = useState<QuestDifficulty>(initial?.difficulty ?? 'easy');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = () => {
    const parsed = Number.parseInt(target, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
      setError('Target must be a positive whole number.');
      return;
    }
    const result = onSubmit({
      title: title.trim(), description: description.trim(), objectiveType,
      pathId: pathId === 'none' ? null : (pathId as PathId), target: parsed, difficulty,
    });
    setError(result.ok ? null : result.error);
  };

  return (
    <View>
      <FormField label="Quest title *" value={title} onChangeText={setTitle} placeholder="e.g. Solve 5 array problems" error={error && title.trim() === '' ? error : undefined} />
      <FormField label="Description" value={description} onChangeText={setDescription} placeholder="What does done look like?" multiline />
      <FieldLabel>Objective</FieldLabel>
      <OptionChips
        options={OBJECTIVE_OPTIONS.map((o) => ({ value: o, label: OBJECTIVE_LABELS[o] }))}
        value={objectiveType} onChange={setObjectiveType} accessibilityLabel="Quest objective"
      />
      <FieldLabel>Path (optional — limits progress to one path)</FieldLabel>
      <OptionChips
        options={[{ value: 'none', label: 'Any path' }, ...PATH_ORDER.map((p) => ({ value: p, label: PATH_META[p].title }))]}
        value={pathId} onChange={setPathId} accessibilityLabel="Quest path"
      />
      <FormField label="Target *" value={target} onChangeText={setTarget} keyboardType="number-pad" placeholder="5" hint={objectiveType === 'EARN_XP' ? 'XP to earn through recorded activities.' : objectiveType === 'CUSTOM_VALIDATED_OBJECTIVE' ? 'Self-validated: you log each completed step yourself.' : 'How much progress completes this quest.'} />
      <FieldLabel>Difficulty (controls the reward tier)</FieldLabel>
      <OptionChips options={DIFFICULTY_OPTIONS} value={difficulty} onChange={setDifficulty} accessibilityLabel="Quest difficulty" />
      <Text style={styles.tierNote}>
        Reward on claim: {PERSONAL_QUEST_REWARDS[difficulty]} XP · one claimed personal reward per objective per day (anti-farming).
        {initial ? ' Changing the objective resets progress to zero — previous steps no longer count toward the new objective.' : ''}
      </Text>
      {error && title.trim() !== '' ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
      <View style={styles.actions}>
        <View style={styles.actionFlex}><PrimaryButton title={submitLabel} onPress={handleSubmit} accessibilityLabel={submitLabel} /></View>
        <Pressable onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    tierNote: { ...theme.typography.caption, color: theme.colors.textSecondary, lineHeight: 18, marginBottom: theme.spacing.md },
    error: { ...theme.typography.bodySmall, color: theme.colors.danger, marginBottom: theme.spacing.md },
    actions: { flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center', marginTop: theme.spacing.sm },
    actionFlex: { flex: 1 },
    cancelBtn: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md },
    cancelText: { ...theme.typography.label, color: theme.colors.textSecondary },
    pressed: { opacity: 0.7 },
  });
}

import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { ACHIEVEMENT_CATEGORIES, ACHIEVEMENT_XP_BY_KIND, rewardKindForCategory } from '@/constants/achievements';
import { toDateKey } from '@/utils/dates';
import type { AchievementRewardKind, AchievementRarity, EvidenceType, VerificationStatus } from '@/types/achievements';
import type { FieldErrors } from '@/services/academicValidation';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, FieldLabel, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }
const RARITIES: readonly { value: AchievementRarity; label: string }[] = [
  { value: 'common', label: 'Common' }, { value: 'uncommon', label: 'Uncommon' }, { value: 'rare', label: 'Rare' },
  { value: 'epic', label: 'Epic' }, { value: 'legendary', label: 'Legendary' },
];
const VERIFICATIONS: readonly { value: VerificationStatus; label: string }[] = [
  { value: 'self-reported', label: 'Self-reported' }, { value: 'evidence-attached', label: 'Evidence attached' },
  { value: 'verified', label: 'Verified (with evidence)' }, { value: 'pending-verification', label: 'Pending verification' },
];
const EVIDENCE: readonly { value: EvidenceType; label: string }[] = [
  { value: 'none', label: 'None' }, { value: 'link', label: 'External link' }, { value: 'local-reference', label: 'Local reference' },
];
const REWARD_KINDS: readonly { value: AchievementRewardKind; label: string }[] = [
  { value: 'achievement', label: `Achievement · ${ACHIEVEMENT_XP_BY_KIND.achievement} XP` },
  { value: 'project-milestone', label: `Project milestone · ${ACHIEVEMENT_XP_BY_KIND['project-milestone']} XP` },
  { value: 'internship', label: `Internship · ${ACHIEVEMENT_XP_BY_KIND.internship} XP` },
  { value: 'certificate', label: `Certificate · ${ACHIEVEMENT_XP_BY_KIND.certificate} XP` },
  { value: 'competition', label: `Competition · ${ACHIEVEMENT_XP_BY_KIND.competition} XP` },
  { value: 'major-award', label: `Major award · ${ACHIEVEMENT_XP_BY_KIND['major-award']} XP` },
];

export default function AchievementEditScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const records = useAchievementsStore((s) => s.records);
  const hasHydrated = useAchievementsStore((s) => s.hasHydrated);
  const createAchievement = useAchievementsStore((s) => s.createAchievement);
  const updateAchievement = useAchievementsStore((s) => s.updateAchievement);
  const deleteAchievement = useAchievementsStore((s) => s.deleteAchievement);

  const existing = id ? records.find((r) => r.id === id) : undefined;
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Projects');
  const [description, setDescription] = useState('');
  const [dateAchieved, setDateAchieved] = useState(toDateKey(new Date()));
  const [organization, setOrganization] = useState('');
  const [issuingInstitution, setIssuingInstitution] = useState('');
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('none');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatus>('self-reported');
  const [rarity, setRarity] = useState<AchievementRarity>('common');
  const [rewardKind, setRewardKind] = useState<AchievementRewardKind>('project-milestone');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [note, setNote] = useState<string | null>(null);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current || !hasHydrated || !existing) return;
    initialised.current = true;
    setTitle(existing.title); setCategory(existing.category); setDescription(existing.description);
    setDateAchieved(existing.dateAchieved); setOrganization(existing.organization);
    setIssuingInstitution(existing.issuingInstitution); setEvidenceType(existing.evidenceType);
    setEvidenceReference(existing.evidenceReference); setExternalUrl(existing.externalUrl ?? '');
    setNotes(existing.notes); setVerificationStatus(existing.verificationStatus); setRarity(existing.rarity);
    setRewardKind(existing.rewardKind);
  }, [hasHydrated, existing]);

  const pickCategory = (c: string) => {
    setCategory(c);
    if (!existing) setRewardKind(rewardKindForCategory(c));
  };

  const onSave = () => {
    setNote(null);
    const input = { title, category, description, dateAchieved, organization, issuingInstitution, evidenceType, evidenceReference, externalUrl, notes, verificationStatus, rarity, rewardKind };
    const r = existing ? updateAchievement(existing.id, input) : createAchievement(input);
    setErrors(r.errors);
    if (r.ok) {
      setNote(existing ? 'Achievement saved. Editing, rarity or status changes never award XP again.' : 'Achievement added — one XP reward posted.');
      if (!existing) router.replace('/achievements/collection');
      else router.back();
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={existing ? 'Edit Achievement' : 'Add Achievement'} subtitle="Evidence stays local/private — nothing is uploaded to cloud storage" showBack />
      <SuccessNote text={note} />
      <FormField label="Title *" value={title} onChangeText={setTitle} error={errors.title} placeholder="e.g. Built and shipped my portfolio project" />
      <FieldLabel>Category *</FieldLabel>
      <OptionChips options={ACHIEVEMENT_CATEGORIES.map((c) => ({ value: c, label: c }))} value={category} onChange={pickCategory} accessibilityLabel="Category presets" />
      <FormField label="Category (custom allowed) *" value={category} onChangeText={(v) => { setCategory(v); if (!existing) setRewardKind(rewardKindForCategory(v)); }} error={errors.category} />
      <FormField label="Description" value={description} onChangeText={setDescription} multiline placeholder="What it involved…" />
      <FormField label="Date achieved (YYYY-MM-DD) *" value={dateAchieved} onChangeText={setDateAchieved} error={errors.dateAchieved} />
      <FormField label="Organization" value={organization} onChangeText={setOrganization} placeholder="Company / community / institution" />
      <FormField label="Issuing institution" value={issuingInstitution} onChangeText={setIssuingInstitution} placeholder="Optional" />
      <FieldLabel>Rarity (your label)</FieldLabel>
      <OptionChips options={RARITIES} value={rarity} onChange={setRarity} accessibilityLabel="Rarity" />
      <FieldLabel>Verification status</FieldLabel>
      {errors.verificationStatus ? <MutedText>{errors.verificationStatus}</MutedText> : null}
      <OptionChips options={VERIFICATIONS} value={verificationStatus} onChange={setVerificationStatus} accessibilityLabel="Verification status" />
      <MutedText>“Verified” means you attached evidence — this app has no official verification process.</MutedText>
      <FieldLabel>Evidence</FieldLabel>
      <OptionChips options={EVIDENCE} value={evidenceType} onChange={setEvidenceType} accessibilityLabel="Evidence type" />
      {evidenceType === 'link' ? <FormField label="Evidence URL *" value={evidenceReference} onChangeText={setEvidenceReference} error={errors.evidenceReference} placeholder="https://…" /> : null}
      {evidenceType === 'local-reference' ? <FormField label="Local evidence reference" value={evidenceReference} onChangeText={setEvidenceReference} error={errors.evidenceReference} hint="A private label/path copy only — files are never uploaded or exposed via public URLs." placeholder="e.g. Certificate file on my device (kept privately)" /> : null}
      <FormField label="External URL" value={externalUrl} onChangeText={setExternalUrl} error={errors.externalUrl} placeholder="https://… (optional)" />
      {!existing ? (
        <>
          <FieldLabel>Reward type (set once at creation)</FieldLabel>
          <OptionChips options={REWARD_KINDS} value={rewardKind} onChange={setRewardKind} accessibilityLabel="Reward type" />
          <MutedText>Auto-suggested from category; changing it later (or rarity/status) never changes XP.</MutedText>
        </>
      ) : (
        <MutedText>{`Reward type fixed at creation: ${existing.rewardKind} (${existing.xpRewardAmount} XP). Edits cannot change it.`}</MutedText>
      )}
      <FormField label="Notes" value={notes} onChangeText={setNotes} multiline />
      <View style={styles.actions}><PrimaryButton title={existing ? 'Save achievement' : 'Add achievement'} onPress={onSave} /></View>
      {existing ? (
        <>
          <View style={styles.actions}><SecondaryButton title="Cancel" onPress={() => router.back()} /></View>
          <ConfirmDeleteButton label={`Delete ${existing.title}`} onConfirm={() => { deleteAchievement(existing.id); router.replace('/achievements/collection'); }} />
        </>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ actions: { marginTop: 12 } });

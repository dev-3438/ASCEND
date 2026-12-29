import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { formatRelativeTime } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { ConfirmDeleteButton, InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';
import { RarityBadge, rarityColor } from '@/components/system/SystemUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }

export default function AchievementDetailScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const records = useAchievementsStore((s) => s.records);
  const hasHydrated = useAchievementsStore((s) => s.hasHydrated);
  const deleteAchievement = useAchievementsStore((s) => s.deleteAchievement);

  const record = id ? records.find((r) => r.id === id) : undefined;
  if (!record) {
    return (
      <AppScreen scroll>
        <AppHeader title="Achievement" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="trophy" title="Achievement not found" message="This achievement may have been deleted. The deletion is preserved in history.">
          <View style={styles.action}><PrimaryButton title="View collection" onPress={() => router.replace('/achievements/collection')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  return (
    <AppScreen scroll>
      <AppHeader title={record.title} subtitle={`${record.category} · ${record.rarity} · ${record.dateAchieved}`} showBack />
      <View style={styles.badgeRow}><RarityBadge rarity={record.rarity} /></View>
      <SystemCard accent={rarityColor(theme, record.rarity)}>
        <InfoRow label="Category" value={record.category} />
        <InfoRow label="Date achieved" value={record.dateAchieved} />
        <InfoRow label="Organization" value={record.organization || '—'} />
        <InfoRow label="Issuing institution" value={record.issuingInstitution || '—'} />
        <InfoRow label="Rarity (your label)" value={record.rarity} />
        <InfoRow label="Verification" value={record.verificationStatus} />
        <InfoRow label="Evidence type" value={record.evidenceType} />
        {record.evidenceReference ? <InfoRow label="Evidence reference" value={record.evidenceReference} /> : null}
        {record.externalUrl ? <InfoRow label="External URL" value={record.externalUrl} /> : null}
        <InfoRow label="Reward" value={`${record.rewardKind} · ${record.xpRewardAmount} XP (once)`} />
        <InfoRow label="Added" value={formatRelativeTime(record.createdAt)} />
      </SystemCard>
      {record.description ? (
        <View style={styles.section}><SectionHeader title="Description" /><MutedText>{record.description}</MutedText></View>
      ) : null}
      {record.notes ? (
        <View style={styles.section}><SectionHeader title="Notes" /><MutedText>{record.notes}</MutedText></View>
      ) : null}
      <MutedText>Evidence is stored as a link or private local reference only — nothing was uploaded to cloud storage, and “verified” is only your label with evidence attached.</MutedText>
      <View style={styles.section}>
        <View style={styles.stack}>
          <SecondaryButton title="Edit achievement" onPress={() => router.push(`/achievements/achievement-edit?id=${record.id}`)} />
        </View>
      </View>
      <ConfirmDeleteButton label={`Delete ${record.title}`} onConfirm={() => { deleteAchievement(record.id); router.replace('/achievements/collection'); }} />
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, action: { marginTop: 16, minWidth: 200 }, badgeRow: { flexDirection: 'row', marginBottom: 12 } });

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { ACHIEVEMENT_CATEGORIES } from '@/constants/achievements';
import { filterAchievements, getAchievementsSummary } from '@/services/achievementsService';
import type { AchievementRarity } from '@/types/achievements';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { CardTitle, FieldLabel, InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';
import { AppIcon } from '@/components/system/AppIcon';
import { RarityBadge, rarityColor } from '@/components/system/SystemUI';

const RARITIES: readonly { value: 'all' | AchievementRarity; label: string }[] = [
  { value: 'all', label: 'All rarities' }, { value: 'common', label: 'Common' }, { value: 'uncommon', label: 'Uncommon' },
  { value: 'rare', label: 'Rare' }, { value: 'epic', label: 'Epic' }, { value: 'legendary', label: 'Legendary' },
];

export default function AchievementsCollectionScreen() {
  const { theme } = useTheme();
  const records = useAchievementsStore((s) => s.records);
  const hasHydrated = useAchievementsStore((s) => s.hasHydrated);
  const [category, setCategory] = useState<string>('All');
  const [rarity, setRarity] = useState<'all' | AchievementRarity>('all');
  const [query, setQuery] = useState('');

  const summary = useMemo(() => getAchievementsSummary(records), [records]);
  const categories = useMemo(() => ['All', ...new Set([...ACHIEVEMENT_CATEGORIES, ...records.map((r) => r.category)])], [records]);
  const visible = useMemo(() => filterAchievements(records, { category, rarity, query }), [records, category, rarity, query]);
  const gold = theme.pathColors.achievements.main;

  return (
    <AppScreen scroll>
      <AppHeader title="Collection" subtitle={`${summary.total} achievements recorded by you`} showBack />
      <FormField label="Search" value={query} onChangeText={setQuery} placeholder="Title, category, organisation…" />
      <FieldLabel>Category</FieldLabel>
      <OptionChips options={categories.map((c) => ({ value: c, label: c }))} value={category} onChange={setCategory} accessibilityLabel="Category filter" />
      <FieldLabel>Rarity</FieldLabel>
      <OptionChips options={RARITIES} value={rarity} onChange={setRarity} accessibilityLabel="Rarity filter" />

      {visible.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="trophy" title={records.length === 0 ? 'Your collection is empty' : 'No matches'} message={records.length === 0 ? 'Add your first project, certificate or milestone.' : 'Try a different category, rarity or search.'}>
          <View style={styles.action}><PrimaryButton title="Add achievement" onPress={() => router.push('/achievements/achievement-edit')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SectionHeader title={`${visible.length} shown`} subtitle="Rarity is your label — not an objective claim" />
          <View style={styles.stack}>
            {visible.map((r) => (
              <Pressable key={r.id} onPress={() => router.push(`/achievements/achievement?id=${r.id}`)} accessibilityRole="button" accessibilityLabel={`${r.title}, ${r.category}, ${r.rarity}`}>
                <SystemCard accent={rarityColor(theme, r.rarity)}>
                  <View style={styles.row}>
                    <View style={[styles.iconWrap, { backgroundColor: theme.pathColors.achievements.soft }]}>
                      <AppIcon name="trophy" size={20} color={gold} />
                    </View>
                    <View style={styles.texts}>
                      <CardTitle>{r.title}</CardTitle>
                      <View style={styles.badgeRow}><RarityBadge rarity={r.rarity} /></View>
                      <MutedText>{`${r.category} · ${r.dateAchieved}`}</MutedText>
                      <MutedText>{`${r.organization || 'No organisation'} · ${r.verificationStatus}`}</MutedText>
                    </View>
                  </View>
                </SystemCard>
              </Pressable>
            ))}
          </View>
          <View style={styles.action}><PrimaryButton title="Add achievement" onPress={() => router.push('/achievements/achievement-edit')} /></View>
        </>
      )}

      {records.length ? (
        <View style={styles.section}>
          <SectionHeader title="Statistics" />
          <SystemCard>
            <InfoRow label="Total achievements" value={String(summary.total)} />
            {summary.byVerification.map((v) => <InfoRow key={v.label} label={v.label} value={String(v.count)} />)}
            {summary.latest ? <InfoRow label="Latest" value={`${summary.latest.title} (${summary.latest.dateAchieved})`} /> : null}
          </SystemCard>
        </View>
      ) : null}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({
    badgeRow: { flexDirection: 'row', marginVertical: 4 },
  stack: { gap: 12 }, section: { marginTop: 24 }, action: { marginTop: 16 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1 },
});

import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { AchievementDefinition, SystemAchievementCategory, SystemAchievementRarity } from '@/types/gamification';
import { ACHIEVEMENT_DEFINITIONS } from '@/constants/gamification';
import { useGamificationStore } from '@/stores/gamificationStore';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { useProgressionStore } from '@/stores/progressionStore';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { FieldLabel } from '@/features/shared/components/ModuleUI';
import { RarityBadge, rarityColor } from '@/components/system/SystemUI';
import { AppIcon } from '@/components/system/AppIcon';
import { formatRelativeTime } from '@/utils/dates';

const CATEGORY_LABELS: Record<SystemAchievementCategory, string> = {
  academic: 'Academic', dsa: 'DSA', gate: 'GATE', consistency: 'Consistency',
  productivity: 'Productivity', milestones: 'Milestones', special: 'Special',
};

const RARITY_OPTIONS: readonly { value: 'all' | SystemAchievementRarity; label: string }[] = [
  { value: 'all', label: 'All rarities' },
  { value: 'common', label: 'Common' }, { value: 'uncommon', label: 'Uncommon' },
  { value: 'rare', label: 'Rare' }, { value: 'epic', label: 'Epic' }, { value: 'legendary', label: 'Legendary' },
];

export function conditionText(def: AchievementDefinition): string {
  const c = def.condition;
  if (c.kind === 'level') return `Reach global Level ${c.target}`;
  if (c.kind === 'streak') return `Reach a ${c.target}-day activity streak`;
  return def.description;
}

export default function AwardsScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unlocks = useGamificationStore((s) => s.achievementUnlocks);
  const hydrated = useGamificationStore((s) => s.hasHydrated);
  const recordedCount = useAchievementsStore((s) => s.records.length);
  const achievementsXP = useProgressionStore((s) => s.player.paths.achievements.totalXP);
  const [rarity, setRarity] = useState<'all' | SystemAchievementRarity>('all');
  const [category, setCategory] = useState<string>('All');

  const unlockById = useMemo(() => new Map(unlocks.map((u) => [u.achievementId, u])), [unlocks]);
  const categories = useMemo(
    () => ['All', ...new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.category))],
    [],
  );
  const visible = useMemo(
    () => ACHIEVEMENT_DEFINITIONS.filter((d) =>
      (rarity === 'all' || d.rarity === rarity) && (category === 'All' || d.category === category),
    ).sort((a, b) => a.displayOrder - b.displayOrder),
    [rarity, category],
  );
  const gold = theme.pathColors.achievements.main;
  const recentUnlocks = useMemo(
    () => [...unlocks].sort((a, b) => b.unlockedAt.localeCompare(a.unlockedAt)).slice(0, 3),
    [unlocks],
  );

  return (
    <AppScreen scroll>
      <AppHeader title="Awards" subtitle="Achievement collection — unlocked once, rewarded once" />

      <SystemCard accent={gold} accessibilityLabel={`${unlocks.length} of ${ACHIEVEMENT_DEFINITIONS.length} system achievements unlocked`}>
        <View style={styles.summaryRow}>
          <View style={[styles.iconWrap, { backgroundColor: theme.pathColors.achievements.soft }]}>
            <AppIcon name="trophy" size={24} color={gold} />
          </View>
          <View style={styles.summaryTexts}>
            <Text style={styles.summaryValue}>
              {unlocks.length} <Text style={styles.summaryTotal}>/ {ACHIEVEMENT_DEFINITIONS.length} unlocked</Text>
            </Text>
            <Text style={styles.summaryLabel}>
              {`${recordedCount} recorded achievement${recordedCount === 1 ? '' : 's'} · Achievements path: ${achievementsXP} XP`}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => router.push('/achievements')}
          accessibilityRole="button"
          accessibilityLabel="Open your recorded achievements collection"
          style={({ pressed }) => [styles.collectionLink, pressed && styles.pressed]}
        >
          <AppIcon name="book" size={16} color={gold} />
          <Text style={styles.collectionLinkText}>Open your recorded achievements & evidence</Text>
          <AppIcon name="chevronRight" size={16} color={gold} />
        </Pressable>
      </SystemCard>

      <View style={styles.section}>
        <FieldLabel>Category</FieldLabel>
        <OptionChips
          options={categories.map((c) => ({ value: c, label: c === 'All' ? 'All' : CATEGORY_LABELS[c as SystemAchievementCategory] }))}
          value={category} onChange={setCategory} accessibilityLabel="Achievement category filter"
        />
        <FieldLabel>Rarity</FieldLabel>
        <OptionChips options={RARITY_OPTIONS} value={rarity} onChange={setRarity} accessibilityLabel="Achievement rarity filter" />
      </View>

      <View style={styles.section}>
        <SectionHeader title="Achievementbook" subtitle={hydrated ? `${visible.length} shown · locked ones reveal their condition when not hidden` : 'Loading…'} />
        {visible.length > 0 ? (
          <View style={styles.stack}>
            {visible.map((def) => {
              const unlock = unlockById.get(def.id);
              const frame = unlock ? rarityColor(theme, def.rarity) : theme.colors.border;
              return (
                <Pressable
                  key={def.id}
                  onPress={() => router.push(`/award/${def.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${unlock ? 'Unlocked' : 'Locked'} achievement: ${def.hidden && !unlock ? 'hidden achievement' : def.name}`}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <SystemCard accent={frame} style={!unlock && styles.locked}>
                    <View style={styles.row}>
                      <View style={[styles.defIcon, { backgroundColor: `${frame}1F` }]}>
                        <AppIcon name={unlock ? (def.icon as never) : 'lock'} size={20} color={unlock ? frame : theme.colors.textMuted} />
                      </View>
                      <View style={styles.texts}>
                        <View style={styles.metaRow}>
                          <RarityBadge rarity={def.rarity} />
                          <Text style={styles.category}>{CATEGORY_LABELS[def.category].toUpperCase()}</Text>
                        </View>
                        <Text style={styles.title}>{def.hidden && !unlock ? '??? Hidden achievement' : def.name}</Text>
                        <Text style={styles.description} numberOfLines={2}>
                          {unlock ? def.description : def.hidden ? 'Unlock condition hidden until discovered.' : conditionText(def)}
                        </Text>
                        <Text style={styles.meta}>
                          {unlock ? `Unlocked ${formatRelativeTime(unlock.unlockedAt)} · +${unlock.rewardXP} XP · ${unlock.verification === 'VERIFIED' ? 'System-verified from your records' : unlock.verification}` : `Reward: ${def.rewardXP} XP on unlock`}
                        </Text>
                      </View>
                    </View>
                  </SystemCard>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <EmptyState icon={<AppIcon name="trophy" size={26} color={gold} />} title="No achievements match" message="Try a different category or rarity filter." />
        )}
      </View>

      {recentUnlocks.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader title="Recent unlocks" subtitle="Newest first" />
          <View style={styles.stack}>
            {recentUnlocks.map((u) => {
              const def = ACHIEVEMENT_DEFINITIONS.find((d) => d.id === u.achievementId);
              if (!def) return null;
              return (
                <Pressable key={u.achievementId} onPress={() => router.push(`/award/${def.id}`)} accessibilityRole="button" accessibilityLabel={`View ${def.name}`}>
                  <SystemCard accent={rarityColor(theme, def.rarity)}>
                    <View style={styles.row}>
                      <View style={[styles.defIcon, { backgroundColor: `${rarityColor(theme, def.rarity)}1F` }]}>
                        <AppIcon name="trophy" size={18} color={rarityColor(theme, def.rarity)} />
                      </View>
                      <View style={styles.texts}>
                        <Text style={styles.title}>{def.name}</Text>
                        <Text style={styles.meta}>{`Unlocked ${formatRelativeTime(u.unlockedAt)} · +${u.rewardXP} XP`}</Text>
                      </View>
                    </View>
                  </SystemCard>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    summaryRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: { width: 48, height: 48, borderRadius: theme.radius.xs, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
    defIcon: { width: 44, height: 44, borderRadius: theme.radius.xs, borderWidth: 1, borderColor: theme.colors.border, alignItems: 'center', justifyContent: 'center' },
    summaryTexts: { flex: 1 },
    summaryValue: { ...theme.typography.title, color: theme.colors.textPrimary },
    summaryTotal: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
    summaryLabel: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    collectionLink: {
      flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.lg,
      paddingVertical: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.border,
    },
    collectionLinkText: { ...theme.typography.label, flex: 1, color: theme.colors.textPrimary },
    section: { marginTop: theme.spacing.xxl },
    stack: { gap: theme.spacing.md },
    pressed: { opacity: 0.85 },
    locked: { opacity: 0.78 },
    row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    texts: { flex: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flexWrap: 'wrap' },
    category: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textSecondary },
    title: { ...theme.typography.label, fontSize: 15, letterSpacing: 0.3, color: theme.colors.textPrimary, marginTop: 4 },
    description: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2, lineHeight: 17 },
    meta: { ...theme.typography.monoSmall, fontSize: 10, color: theme.colors.textMuted, marginTop: 5 },
  });
}

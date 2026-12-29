import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { Achievement } from '@/types/achievement';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';
import { RarityBadge, rarityColor } from '@/components/system/SystemUI';

interface AchievementCardProps {
  achievement: Achievement;
}

export function AchievementCard({ achievement }: AchievementCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const gold = theme.pathColors.achievements;
  const frame = achievement.unlocked ? rarityColor(theme, achievement.tierLabel) : theme.colors.border;

  return (
    <SystemCard
      accent={frame}
      style={[styles.card, !achievement.unlocked && styles.locked]}
      accessibilityLabel={`${achievement.title}, ${achievement.unlocked ? 'unlocked' : 'locked'}`}
    >
      <View style={styles.row}>
        <View
          style={[
            styles.iconWrap,
            { backgroundColor: achievement.unlocked ? gold.soft : theme.colors.surfaceSecondary },
          ]}
        >
          <AppIcon
            name={achievement.unlocked ? 'trophy' : 'lock'}
            size={22}
            color={achievement.unlocked ? frame : theme.colors.textMuted}
          />
        </View>
        <View style={styles.texts}>
          <View style={styles.metaRow}>
            <RarityBadge rarity={achievement.tierLabel} />
            <Text style={styles.status}>
              {achievement.unlocked ? '· Unlocked (demo)' : '· Locked'}
            </Text>
          </View>
          <Text style={styles.title}>{achievement.title}</Text>
          <Text style={styles.description}>{achievement.description}</Text>
        </View>
      </View>
    </SystemCard>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { padding: theme.spacing.md },
    locked: { opacity: 0.82 },
    row: { flexDirection: 'row', gap: theme.spacing.md, alignItems: 'center' },
    iconWrap: {
      width: 46,
      height: 46,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    tier: { ...theme.typography.overline, fontSize: 10, letterSpacing: 1.2 },
    status: { ...theme.typography.caption, color: theme.colors.textMuted },
    title: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary, marginTop: 3 },
    description: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2, lineHeight: 17 },
  });
}

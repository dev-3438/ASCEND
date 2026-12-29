import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { PathId, PathViewModel } from '@/types/progression';
import { formatNumber } from '@/utils/progress';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { PlayerLevelBadge } from '@/components/ui/PlayerLevelBadge';
import { XPBar } from '@/components/ui/XPBar';
import { CornerBrackets } from '@/components/system/SystemUI';

export const PATH_ICONS: Record<PathId, AppIconName> = {
  academics: 'book',
  dsa: 'code',
  gate: 'gate',
  achievements: 'trophy',
};

interface PathCardProps {
  path: PathViewModel;
  variant?: 'list' | 'grid';
  onPress?: () => void;
}

/**
 * One progression path, driven entirely by engine values (level, lifetime
 * XP, within-level progress). Colour resolves from the theme path palette.
 */
export function PathCard({ path, variant = 'list', onPress }: PathCardProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const colors = theme.pathColors[path.id];
  const icon = PATH_ICONS[path.id];
  const label = `${path.title}, level ${path.level}, ${formatNumber(path.totalXP)} total XP, ${formatNumber(
    path.remainingXP,
  )} XP to level ${path.level + 1}`;

  const body =
    variant === 'list' ? (
      <>
        <View style={styles.listTop}>
          <View style={[styles.iconWrap, { backgroundColor: colors.soft }]}>
            <AppIcon name={icon} size={24} color={colors.main} />
          </View>
          <View style={styles.listTexts}>
            <Text style={styles.title}>{path.title}</Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {path.subtitle}
            </Text>
          </View>
          <PlayerLevelBadge level={path.level} accent={colors.main} />
        </View>
        <View style={styles.statRow}>
          <View style={styles.statLeft}>
            {path.statValue ? (
              <>
                <Text style={styles.statValue}>{path.statValue}</Text>
                <Text style={styles.statLabel}>{path.statLabel}</Text>
              </>
            ) : (
              <Text style={styles.statValue}>{formatNumber(path.totalXP)} XP</Text>
            )}
          </View>
          <Text style={styles.xpText}>
            {formatNumber(path.currentLevelXP)} / {formatNumber(path.xpToNextLevel)} XP
          </Text>
        </View>
        <XPBar
          xp={path.currentLevelXP}
          xpToNextLevel={path.xpToNextLevel}
          color={colors.main}
          compact
        />
        <Text style={styles.nextText}>
          {formatNumber(path.remainingXP)} XP to Level {path.level + 1} · {formatNumber(path.totalXP)}{' '}
          total XP
        </Text>
      </>
    ) : (
      <>
        <View style={styles.gridTop}>
          <View style={[styles.iconWrapSmall, { backgroundColor: colors.soft }]}>
            <AppIcon name={icon} size={20} color={colors.main} />
          </View>
          <PlayerLevelBadge level={path.level} accent={colors.main} />
        </View>
        <Text style={styles.title} numberOfLines={1}>
          {path.title}
        </Text>
        {path.statValue ? (
          <>
            <Text style={styles.statValueGrid} numberOfLines={1}>
              {path.statValue}
            </Text>
            <Text style={styles.statLabel} numberOfLines={1}>
              {path.statLabel}
            </Text>
          </>
        ) : (
          <Text style={styles.statValueGrid}>{formatNumber(path.totalXP)} XP</Text>
        )}
        <View style={styles.gridBar}>
          <XPBar
            xp={path.currentLevelXP}
            xpToNextLevel={path.xpToNextLevel}
            color={colors.main}
            compact
          />
        </View>
        <Text style={styles.xpTextGrid}>
          {formatNumber(path.remainingXP)} XP to Lv {path.level + 1}
        </Text>
      </>
    );

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.card,
        variant === 'grid' && styles.cardGrid,
        pressed && onPress && styles.pressed,
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: colors.main }]} />
      <CornerBrackets color={colors.main} size={11} />
      {body}
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.border,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      padding: theme.spacing.lg,
      overflow: 'hidden',
      elevation: theme.elevation.card,
      shadowColor: '#000000',
      shadowOpacity: theme.isDark ? 0 : 0.05,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 3 },
    },
    cardGrid: { flexGrow: 1, flexBasis: '47%' },
    pressed: { opacity: 0.88, transform: [{ scale: 0.985 }] },
    accentBar: {
      position: 'absolute',
      left: 0,
      top: theme.spacing.lg,
      bottom: theme.spacing.lg,
      width: 3,
      borderRadius: 2,
    },
    listTop: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    gridTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: theme.spacing.md,
    },
    iconWrap: {
      width: 48,
      height: 48,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconWrapSmall: {
      width: 38,
      height: 38,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    listTexts: { flex: 1 },
    statLeft: { flexShrink: 1 },
    title: { ...theme.typography.heading, letterSpacing: 0.5, color: theme.colors.textPrimary },
    subtitle: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    statRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginTop: theme.spacing.lg,
      marginBottom: theme.spacing.sm,
      gap: theme.spacing.md,
    },
    statValue: { ...theme.typography.monoLarge, fontSize: 19, lineHeight: 24, color: theme.colors.textPrimary },
    statValueGrid: {
      ...theme.typography.monoLarge, fontSize: 16, lineHeight: 21,
      color: theme.colors.textPrimary,
      marginTop: theme.spacing.sm,
    },
    statLabel: { ...theme.typography.monoSmall, fontSize: 9, color: theme.colors.textMuted, marginTop: 3 },
    xpText: { ...theme.typography.monoSmall, color: theme.colors.textMuted },
    xpTextGrid: {
      ...theme.typography.monoSmall,
      color: theme.colors.textMuted,
      fontWeight: '600',
      marginTop: theme.spacing.sm,
    },
    nextText: {
      ...theme.typography.monoSmall,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.sm,
    },
    gridBar: { marginTop: theme.spacing.md },
  });
}

import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { PathViewModel } from '@/types/progression';
import { formatNumber } from '@/utils/progress';
import { AppIcon } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';
import { PlayerLevelBadge } from '@/components/ui/PlayerLevelBadge';

interface PathToggleRowProps {
  path: PathViewModel;
  onToggle: (enabled: boolean) => void;
}

export function PathToggleRow({ path, onToggle }: PathToggleRowProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const colors = theme.pathColors[path.id];

  return (
    <View style={styles.row}>
      <View style={[styles.iconWrap, { backgroundColor: colors.soft }]}>
        <AppIcon name={PATH_ICONS[path.id]} size={20} color={colors.main} />
      </View>
      <View style={styles.texts}>
        <Text style={styles.title} numberOfLines={1}>
          {path.title}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          Level {path.level} · {formatNumber(path.totalXP)} XP total
        </Text>
      </View>
      <PlayerLevelBadge level={path.level} accent={colors.main} />
      <Pressable
        onPress={() => onToggle(!path.enabled)}
        accessibilityRole="switch"
        accessibilityState={{ checked: path.enabled }}
        accessibilityLabel={`${path.title} path ${path.enabled ? 'enabled' : 'disabled'}`}
        style={({ pressed }) => [pressed && styles.pressed]}
        hitSlop={4}
      >
        <View
          style={[
            styles.track,
            {
              backgroundColor: path.enabled ? colors.main : theme.colors.surfaceSecondary,
              borderColor: path.enabled ? colors.main : theme.colors.borderStrong,
            },
          ]}
        >
          <View style={[styles.knob, path.enabled ? styles.knobOn : styles.knobOff]} />
        </View>
      </Pressable>
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.sm },
    iconWrap: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    title: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    meta: { ...theme.typography.monoSmall, color: theme.colors.textSecondary, marginTop: 2 },
    track: {
      width: 46,
      height: 26,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      justifyContent: 'center',
      paddingHorizontal: 2,
    },
    knob: {
      width: 20,
      height: 20,
      borderRadius: theme.radius.pill,
      backgroundColor: '#FFFFFF',
      shadowColor: '#000000',
      shadowOpacity: 0.2,
      shadowRadius: 3,
      shadowOffset: { width: 0, height: 1 },
      elevation: 2,
    },
    knobOn: { alignSelf: 'flex-end' },
    knobOff: { alignSelf: 'flex-start' },
    pressed: { opacity: 0.8 },
  });
}

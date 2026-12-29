import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AVATAR_PRESETS } from '@/constants/avatars';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { AppIcon } from '@/components/system/AppIcon';

interface AvatarPickerProps {
  selectedAvatarId: string;
  onSelect: (avatarId: string) => void;
}

export function AvatarPicker({ selectedAvatarId, onSelect }: AvatarPickerProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.grid} accessibilityLabel="Choose an avatar">
      {AVATAR_PRESETS.map((preset) => {
        const selected = preset.id === selectedAvatarId;
        return (
          <Pressable
            key={preset.id}
            onPress={() => onSelect(preset.id)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={`Avatar ${preset.name}`}
            style={({ pressed }) => [
              styles.tile,
              selected && styles.tileSelected,
              pressed && styles.pressed,
            ]}
          >
            <PlayerAvatar avatarId={preset.id} size={56} showStatusDot={false} />
            <Text style={[styles.name, selected && styles.nameSelected]} numberOfLines={1}>
              {preset.name}
            </Text>
            {selected ? (
              <View style={styles.checkBadge}>
                <AppIcon name="check" size={11} color={theme.colors.onPrimary} strokeWidth={2.4} />
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md },
    tile: {
      width: '30.5%',
      flexGrow: 1,
      alignItems: 'center',
      paddingVertical: theme.spacing.md,
      paddingHorizontal: theme.spacing.sm,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSecondary,
    },
    tileSelected: { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
    pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
    name: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: theme.spacing.sm, fontWeight: '600' },
    nameSelected: { color: theme.colors.primary },
    checkBadge: {
      position: 'absolute',
      top: 6,
      right: 6,
      width: 18,
      height: 18,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}

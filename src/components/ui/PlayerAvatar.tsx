import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getAvatarPreset } from '@/constants/avatars';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';

interface PlayerAvatarProps {
  /** Preset avatar id (constants/avatars). */
  avatarId?: string;
  /** When given, initials derive from this name; otherwise preset initials show. */
  displayName?: string;
  size?: number;
  /** Overrides the preset tint (e.g. a path colour for non-player usages). */
  accent?: string;
  showStatusDot?: boolean;
}

function getInitials(displayName: string): string {
  const parts = displayName.trim().split(/[\s_]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Player avatar tile. Phase 2 renders preset vector tiles; real artwork
 * can replace the rendering behind this component without touching callers.
 */
export function PlayerAvatar({
  avatarId,
  displayName,
  size = 56,
  accent,
  showStatusDot = true,
}: PlayerAvatarProps) {
  const { theme } = useTheme();
  const preset = getAvatarPreset(avatarId ?? 'astra-01');
  const tint = accent ?? (theme.isDark ? preset.tint : preset.tintLight);
  const styles = useMemo(() => createStyles(theme, size, tint), [theme, size, tint]);
  const initials = displayName ? getInitials(displayName) : preset.initials;

  return (
    <View
      style={styles.avatar}
      accessibilityLabel={displayName ? `${displayName} avatar` : `${preset.name} avatar`}
      accessibilityRole="image"
    >
      <Text style={[styles.initials, { fontSize: Math.round(size * 0.34) }]}>{initials}</Text>
      {showStatusDot ? <View style={styles.statusDot} /> : null}
    </View>
  );
}

function createStyles(theme: AppTheme, size: number, tint: string) {
  return StyleSheet.create({
    avatar: {
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.16),
      backgroundColor: `${tint}26`,
      borderWidth: 1,
      borderColor: `${tint}59`,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initials: { ...theme.typography.heading, color: tint, fontWeight: '800' },
    statusDot: {
      position: 'absolute',
      right: -2,
      bottom: -2,
      width: Math.max(10, size * 0.2),
      height: Math.max(10, size * 0.2),
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.success,
      borderWidth: 2,
      borderColor: theme.colors.surface,
    },
  });
}

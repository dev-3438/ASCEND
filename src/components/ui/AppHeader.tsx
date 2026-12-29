import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppIcon } from '@/components/system/AppIcon';

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  onBackPress?: () => void;
  rightAction?: ReactNode;
}

export function AppHeader({ title, subtitle, showBack, onBackPress, rightAction }: AppHeaderProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const handleBack = () => {
    if (onBackPress) onBackPress();
    else if (router.canGoBack()) router.back();
  };

  return (
    <View style={styles.header}>
      <View style={styles.left}>
        {showBack ? (
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={styles.backButton}
          >
            <AppIcon name="chevronLeft" size={20} color={theme.colors.textPrimary} />
          </Pressable>
        ) : null}
        <View style={styles.titles}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightAction}
      <View pointerEvents="none" style={styles.rule} />
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: theme.spacing.xl,
      paddingBottom: theme.spacing.md,
      gap: theme.spacing.md,
    },
    rule: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 1,
      backgroundColor: theme.colors.border,
      opacity: 0.7,
    },
    left: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, flex: 1 },
    titles: { flex: 1 },
    title: { ...theme.typography.titleLarge, letterSpacing: 0.4, color: theme.colors.textPrimary },
    subtitle: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: 2 },
    backButton: {
      width: 38,
      height: 38,
      borderRadius: theme.radius.xs,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
}

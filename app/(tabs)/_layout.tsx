import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { layout } from '@/theme/spacing';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';

const TAB_ICONS: Record<string, AppIconName> = {
  index: 'home',
  progress: 'chart',
  quests: 'target',
  awards: 'trophy',
  profile: 'user',
};

export default function TabsLayout() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const renderIcon =
    (name: AppIconName) =>
    ({ color, size }: { focused?: boolean; color: unknown; size: number }) => (
      <AppIcon name={name} size={size} color={String(color)} />
    );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarLabelStyle: styles.label,
        tabBarStyle: {
          backgroundColor: theme.colors.tabBarBackground,
          borderTopColor: theme.colors.borderStrong,
          borderTopWidth: 1,
          elevation: 0,
          height: layout.tabBarHeight + insets.bottom,
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 8,
          paddingHorizontal: 8,
        },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Home', tabBarIcon: renderIcon(TAB_ICONS.index), tabBarAccessibilityLabel: 'Home' }}
      />
      <Tabs.Screen
        name="progress"
        options={{ title: 'Progress', tabBarIcon: renderIcon(TAB_ICONS.progress), tabBarAccessibilityLabel: 'Progress' }}
      />
      <Tabs.Screen
        name="quests"
        options={{ title: 'Quests', tabBarIcon: renderIcon(TAB_ICONS.quests), tabBarAccessibilityLabel: 'Quests' }}
      />
      <Tabs.Screen
        name="awards"
        options={{ title: 'Awards', tabBarIcon: renderIcon(TAB_ICONS.awards), tabBarAccessibilityLabel: 'Awards' }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'Profile', tabBarIcon: renderIcon(TAB_ICONS.profile), tabBarAccessibilityLabel: 'Profile' }}
      />
    </Tabs>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    label: { fontSize: 10, lineHeight: 13, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', marginTop: 2 },
  });
}

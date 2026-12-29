import { Stack } from 'expo-router';
import { useTheme } from '@/theme/useTheme';

export default function AchievementsLayout() {
  const { theme } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="collection" />
      <Stack.Screen name="achievement" />
      <Stack.Screen name="achievement-edit" />
    </Stack>
  );
}

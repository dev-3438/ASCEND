import { Stack } from 'expo-router';
import { useTheme } from '@/theme/useTheme';

export default function DsaLayout() {
  const { theme } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="problems" />
      <Stack.Screen name="problem" />
      <Stack.Screen name="problem-edit" />
      <Stack.Screen name="topics" />
      <Stack.Screen name="contests" />
      <Stack.Screen name="sessions" />
      <Stack.Screen name="analytics" />
    </Stack>
  );
}

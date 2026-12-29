import { Stack } from 'expo-router';
import { useTheme } from '@/theme/useTheme';

export default function GateLayout() {
  const { theme } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background }, animation: 'slide_from_right' }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="subjects" />
      <Stack.Screen name="subject" />
      <Stack.Screen name="subject-edit" />
      <Stack.Screen name="topic" />
      <Stack.Screen name="topic-edit" />
      <Stack.Screen name="lectures" />
      <Stack.Screen name="dpp" />
      <Stack.Screen name="pyq" />
      <Stack.Screen name="mocks" />
      <Stack.Screen name="revisions" />
      <Stack.Screen name="analytics" />
    </Stack>
  );
}

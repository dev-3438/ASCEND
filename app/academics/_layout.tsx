import { Stack } from 'expo-router';
import { useTheme } from '@/theme/useTheme';

export default function AcademicsLayout() {
  const { theme } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="profile" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="term" />
      <Stack.Screen name="term-edit" />
      <Stack.Screen name="subject" />
      <Stack.Screen name="subject-edit" />
      <Stack.Screen name="marks" />
      <Stack.Screen name="analytics" />
      <Stack.Screen name="grading-schemes" />
      <Stack.Screen name="history" />
    </Stack>
  );
}

import { Stack } from 'expo-router';
import { useTheme } from '@/theme/useTheme';

export default function OnboardingLayout() {
  const { theme } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="player" />
      <Stack.Screen name="education" />
      <Stack.Screen name="paths" />
      <Stack.Screen name="goals" />
    </Stack>
  );
}

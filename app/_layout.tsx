import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useTheme } from '@/theme/useTheme';
import { useThemeStore } from '@/stores/themeStore';
import { useProgressionStore } from '@/stores/progressionStore';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useDsaStore } from '@/stores/dsaStore';
import { useGateStore } from '@/stores/gateStore';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { useQuestsStore } from '@/stores/questsStore';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { useGamificationStore } from '@/stores/gamificationStore';
import { ensureQuestsGenerated } from '@/services/gamificationOrchestrator';
import { initCloudSync } from '@/services/cloudSyncService';
import { GamificationCelebrationOverlay } from '@/features/gamification/components/GamificationOverlays';
import { ProgressionCelebrationOverlay } from '@/components/system/LevelUpOverlay';

// Keep the native splash visible until the persisted theme preference has
// been read, so the first frame never flashes the wrong colour scheme.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator() {
  const { theme, hasHydrated } = useTheme();

  useEffect(() => {
    if (hasHydrated) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [hasHydrated]);

  return (
    <>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.colors.background },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="(auth)" options={{ animation: 'fade' }} />
        <Stack.Screen name="onboarding" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="academics" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="dsa" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="gate" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="achievements" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="activity-history" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="path/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quests/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quests/create" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="quests/edit" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="award/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
      </Stack>
      <ProgressionCelebrationOverlay />
      <GamificationCelebrationOverlay />
    </>
  );
}

export default function RootLayout() {
  // ThemeProvider owns preference hydration; the store flag also lets
  // children (and tests) know when the persisted choice is ready.
  useThemeStore((s) => s.hasHydrated);

  // Restore the persisted player/ledger + all Phase 3 module snapshots once.
  const hydrateProgression = useProgressionStore((s) => s.hydrate);
  const hydrateAcademics = useAcademicsStore((s) => s.hydrate);
  const hydrateDsa = useDsaStore((s) => s.hydrate);
  const hydrateGate = useGateStore((s) => s.hydrate);
  const hydrateAchievements = useAchievementsStore((s) => s.hydrate);
  const hydrateQuests = useQuestsStore((s) => s.hydrate);
  const hydrateNotifications = useNotificationsStore((s) => s.hydrate);
  const hydrateGamification = useGamificationStore((s) => s.hydrate);
  useEffect(() => {
    void Promise.allSettled([
      hydrateProgression(),
      hydrateAcademics(),
      hydrateDsa(),
      hydrateGate(),
      hydrateAchievements(),
      hydrateQuests(),
      hydrateNotifications(),
      hydrateGamification(),
    ]).then(() => {
      // Idempotent per-period generation + expiration sweep, safe on every launch.
      ensureQuestsGenerated();
      // Phase 5: background cloud sync (inert unless EXPO_PUBLIC_* env vars
      // are configured and the user is signed in; never blocks local play).
      initCloudSync();
    });
  }, [hydrateProgression, hydrateAcademics, hydrateDsa, hydrateGate, hydrateAchievements, hydrateQuests, hydrateNotifications, hydrateGamification]);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <RootNavigator />
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

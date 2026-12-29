import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AscendEmblem } from '@/components/system/AscendEmblem';
import { CornerBrackets, SystemBackground } from '@/components/system/SystemUI';
import { APP_NAME, APP_TAGLINE_UPPERCASE, PHASE_LABEL } from '@/constants/app';
import { useProgressionStore } from '@/stores/progressionStore';

const BOOT_MESSAGES: readonly string[] = [
  'INITIALIZING ASCEND SYSTEM...',
  'PLAYER PROFILE DETECTED',
  'PROGRESSION SYSTEM ONLINE',
];

/**
 * Cinematic System boot splash. One-shot sequence (emblem → energy ring →
 * wordmark → tagline → staged boot messages → progress hairline), then routes
 * once progression hydration completes. All motion collapses to final states
 * under reduced-motion. Native splash covers JS load + theme hydration.
 */
export default function SplashRoute() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduceMotion = useReducedMotion();
  const [bootPhase, setBootPhase] = useState(reduceMotion ? 2 : 0);

  const emblemOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const emblemScale = useSharedValue(reduceMotion ? 1 : 0.86);
  const ringOpacity = useSharedValue(reduceMotion ? 0 : 0.9);
  const ringScale = useSharedValue(reduceMotion ? 1 : 0.82);
  const lineWidth = useSharedValue(reduceMotion ? 64 : 0);
  const titleOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const titleY = useSharedValue(reduceMotion ? 0 : 10);
  const taglineOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const footerOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const loadProgress = useSharedValue(reduceMotion ? 100 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    emblemOpacity.value = withTiming(1, { duration: 550 });
    emblemScale.value = withSpring(1, { damping: 16, stiffness: 110 });
    ringOpacity.value = withDelay(150, withTiming(0, { duration: 1150 }));
    ringScale.value = withDelay(150, withTiming(1.14, { duration: 1150 }));
    lineWidth.value = withDelay(350, withTiming(64, { duration: 650 }));
    titleOpacity.value = withDelay(280, withTiming(1, { duration: 450 }));
    titleY.value = withDelay(280, withTiming(0, { duration: 450 }));
    taglineOpacity.value = withDelay(580, withTiming(1, { duration: 500 }));
    footerOpacity.value = withDelay(720, withTiming(1, { duration: 500 }));
    loadProgress.value = withDelay(420, withTiming(100, { duration: 1150 }));

    const t1 = setTimeout(() => setBootPhase(1), 560);
    const t2 = setTimeout(() => setBootPhase(2), 1120);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // Animations run once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduceMotion]);

  const progressionHydrated = useProgressionStore((s) => s.hasHydrated);
  useEffect(() => {
    if (!progressionHydrated) return;
    const timeout = setTimeout(() => {
      router.replace('/(tabs)');
    }, 1700);
    return () => clearTimeout(timeout);
  }, [progressionHydrated]);

  const emblemStyle = useAnimatedStyle(() => ({
    opacity: emblemOpacity.value,
    transform: [{ scale: emblemScale.value }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));
  const lineStyle = useAnimatedStyle(() => ({ width: lineWidth.value }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleY.value }],
  }));
  const taglineStyle = useAnimatedStyle(() => ({ opacity: taglineOpacity.value }));
  const footerStyle = useAnimatedStyle(() => ({ opacity: footerOpacity.value }));
  const barStyle = useAnimatedStyle(() => ({ width: `${loadProgress.value}%` }));

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right', 'bottom']}>
      <SystemBackground />
      <View style={styles.window} accessibilityLabel="ASCEND loading">
        <CornerBrackets color={theme.colors.accentCyan} size={16} />
        <Text style={styles.bootKicker}>SYS // BOOT SEQUENCE</Text>
        <View style={styles.emblemRow}>
          <Animated.View style={[styles.energyLine, lineStyle]} />
          <View style={styles.emblemWrap}>
            <Animated.View pointerEvents="none" style={[styles.ring, ringStyle]} />
            <Animated.View style={emblemStyle}>
              <AscendEmblem size={118} />
            </Animated.View>
          </View>
          <Animated.View style={[styles.energyLine, lineStyle]} />
        </View>

        <Animated.View style={[styles.titleWrap, titleStyle]}>
          <Text style={styles.wordmark}>{APP_NAME}</Text>
        </Animated.View>

        <Animated.Text style={[styles.tagline, taglineStyle]}>{APP_TAGLINE_UPPERCASE}</Animated.Text>

        <Animated.View style={[styles.footer, footerStyle]}>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, barStyle]} />
            <View pointerEvents="none" style={styles.barTicks}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((t) => (
                <View key={t} style={styles.barTick} />
              ))}
            </View>
          </View>
          <Text style={styles.status}>{BOOT_MESSAGES[bootPhase]}</Text>
        </Animated.View>
      </View>

      <Text style={styles.phase}>{PHASE_LABEL}</Text>
    </SafeAreaView>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: theme.colors.background,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.xl,
    },
    window: {
      alignItems: 'center',
      paddingVertical: theme.spacing.xxxl,
      paddingHorizontal: theme.spacing.xxl,
      borderWidth: 1,
      borderColor: theme.colors.borderStrong,
      borderRadius: theme.radius.sm,
      backgroundColor: `${theme.colors.surface}99`,
    },
    bootKicker: {
      ...theme.typography.monoSmall,
      color: theme.colors.accentCyan,
      marginBottom: theme.spacing.lg,
    },
    emblemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.md },
    emblemWrap: { alignItems: 'center', justifyContent: 'center' },
    ring: {
      position: 'absolute',
      width: 168,
      height: 168,
      borderRadius: 84,
      borderWidth: 1,
      borderColor: theme.colors.accentCyan,
    },
    energyLine: { height: 1, backgroundColor: theme.colors.primary, opacity: 0.75 },
    titleWrap: { marginTop: theme.spacing.xxl },
    wordmark: {
      ...theme.typography.display,
      fontSize: 40,
      lineHeight: 46,
      letterSpacing: 10,
      color: theme.colors.textPrimary,
      textAlign: 'center',
    },
    tagline: {
      ...theme.typography.overline,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.md,
      textAlign: 'center',
    },
    footer: { alignItems: 'center', marginTop: theme.spacing.xxxl },
    barTrack: {
      width: 176,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.colors.surfaceSecondary,
      overflow: 'hidden',
    },
    barFill: {
      height: '100%',
      borderRadius: 2,
      backgroundColor: theme.colors.primary,
    },
    barTicks: {
      position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
      flexDirection: 'row', justifyContent: 'space-evenly',
    },
    barTick: { width: 1, height: '100%', backgroundColor: theme.colors.background, opacity: 0.5 },
    status: {
      ...theme.typography.monoSmall,
      color: theme.colors.accentCyan,
      marginTop: theme.spacing.md,
      textAlign: 'center',
    },
    phase: {
      position: 'absolute',
      bottom: theme.spacing.xxl,
      ...theme.typography.caption,
      color: theme.colors.textMuted,
      letterSpacing: 1.4,
      textTransform: 'uppercase',
    },
  });
}

import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import type { LastXPGain } from '@/stores/progressionStore';

interface XPGainIndicatorProps {
  gain: LastXPGain | null;
  /** Called after the float finishes so the parent can clear the gain. */
  onDone?: () => void;
}

/**
 * Floating "+20 XP" confirmation. Keyed by transaction so each award
 * replays cleanly; with reduced motion it simply fades in place.
 */
export function XPGainIndicator({ gain, onDone }: XPGainIndicatorProps) {
  const { theme } = useTheme();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  const transactionId = gain?.transactionId;

  useEffect(() => {
    if (!gain) return;
    progress.value = 0;
    progress.value = withTiming(1, { duration: reduceMotion ? 500 : 1500 });
    const timeout = setTimeout(
      () => onDone?.(),
      reduceMotion ? 600 : 1600,
    );
    return () => clearTimeout(timeout);
    // Replay only when a new transaction lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transactionId]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value === 0 ? 0 : 1 - progress.value,
    transform: [
      {
        translateY: reduceMotion ? 0 : -38 * progress.value,
      },
      {
        scale: 1 + 0.12 * Math.sin(progress.value * Math.PI),
      },
    ],
  }));

  if (!gain) return null;

  const tint =
    gain.path === 'academics'
      ? theme.colors.primary
      : gain.path === 'dsa'
        ? theme.colors.success
        : gain.path === 'gate'
          ? theme.colors.purple
          : theme.colors.gold;
  const label = gain.amount >= 0 ? `+${gain.amount} XP` : `${gain.amount} XP`;

  return (
    <Animated.View
      key={gain.transactionId}
      pointerEvents="none"
      style={[styles.wrap, animatedStyle]}
      accessibilityElementsHidden
    >
      <Text style={[styles.text, { color: tint }]}>{label}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 0, right: 12, zIndex: 20 },
  text: { fontSize: 17, lineHeight: 22, fontWeight: '800' },
});

import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import { clamp01 } from '@/utils/progress';

interface ProgressBarProps {
  /** 0..1 (values outside are clamped). */
  progress: number;
  color?: string;
  height?: number;
  accessibilityLabel?: string;
}

export function ProgressBar({
  progress,
  color,
  height = 8,
  accessibilityLabel,
}: ProgressBarProps) {
  const { theme } = useTheme();
  const clamped = clamp01(progress);
  const width = useSharedValue(clamped * 100);

  useEffect(() => {
    width.value = withSpring(clamped * 100, { damping: 20, stiffness: 140 });
  }, [clamped, width]);

  const animatedStyle = useAnimatedStyle(() => ({
    width: `${width.value}%`,
  }));

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[
        styles.track,
        { height, backgroundColor: theme.colors.surfaceSecondary, borderRadius: height / 2 },
      ]}
    >
      <Animated.View
        style={[
          styles.fill,
          animatedStyle,
          { backgroundColor: color ?? theme.colors.primary, borderRadius: height / 2 },
        ]}
      >
        <View style={[styles.cap, { backgroundColor: theme.colors.textPrimary }]} />
      </Animated.View>
      <View pointerEvents="none" style={styles.ticks}>
        {TICKS.map((t) => (
          <View key={t} style={[styles.tick, { backgroundColor: theme.colors.background }]} />
        ))}
      </View>
    </View>
  );
}

const TICKS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const styles = StyleSheet.create({
  track: { width: '100%', overflow: 'hidden' },
  fill: { height: '100%' },
  cap: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 3, opacity: 0.45 },
  ticks: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'space-evenly',
  },
  tick: { width: 1, height: '100%', opacity: 0.35 },
});

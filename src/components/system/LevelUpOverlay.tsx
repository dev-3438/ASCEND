import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { AscendEmblem } from '@/components/system/AscendEmblem';
import { CornerBrackets } from '@/components/system/SystemUI';
import { AppIcon } from '@/components/system/AppIcon';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { useProgressionStore, type ProgressionCelebration } from '@/stores/progressionStore';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const PARTICLES: readonly { x: number; delay: number; size: number; drift: number }[] = [
  { x: -110, delay: 0, size: 6, drift: -30 },
  { x: -70, delay: 90, size: 4, drift: 24 },
  { x: -34, delay: 160, size: 7, drift: -18 },
  { x: 6, delay: 60, size: 5, drift: 30 },
  { x: 42, delay: 130, size: 4, drift: -26 },
  { x: 78, delay: 30, size: 6, drift: 18 },
  { x: 112, delay: 110, size: 5, drift: -34 },
  { x: -92, delay: 200, size: 4, drift: 12 },
  { x: 96, delay: 180, size: 4, drift: 28 },
  { x: -18, delay: 220, size: 5, drift: -12 },
];

function Particle({ offsetX, delay, size, drift, color, reduceMotion }: {
  offsetX: number;
  delay: number;
  size: number;
  drift: number;
  color: string;
  reduceMotion: boolean;
}) {
  const progress = useSharedValue(0);
  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withDelay(delay, withTiming(1, { duration: 1100 }));
  }, [delay, progress, reduceMotion]);

  const style = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0 : 1 - progress.value,
    transform: [
      { translateX: offsetX + drift * progress.value },
      { translateY: -90 * progress.value },
      { scale: 1 - progress.value * 0.4 },
    ],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: '50%',
          top: '38%',
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** Global level-up / rank-up celebration, driven by the progression store. */
export function LevelUpOverlay({
  celebration,
  onDismiss,
}: {
  celebration: ProgressionCelebration;
  onDismiss: () => void;
}) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduceMotion = useReducedMotion();
  const cardScale = useSharedValue(reduceMotion ? 1 : 0.9);
  const cardOpacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    cardOpacity.value = withTiming(1, { duration: 220 });
    cardScale.value = withSpring(1, { damping: 15, stiffness: 160 });
  }, [cardOpacity, cardScale, reduceMotion]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  const isRankUp = celebration.kind === 'rank-up';
  const accent = isRankUp ? theme.colors.gold : theme.colors.primary;

  return (
    <View style={styles.backdrop} accessibilityViewIsModal accessibilityLabel={isRankUp ? 'Rank up' : 'Level up'}>
      {PARTICLES.map((particle, index) => (
        <Particle
          key={index}
          offsetX={particle.x}
          delay={particle.delay}
          size={particle.size}
          drift={particle.drift}
          color={index % 2 === 0 ? theme.colors.accentCyan : accent}
          reduceMotion={reduceMotion}
        />
      ))}
      <Animated.View style={[styles.card, cardStyle]}>
        <CornerBrackets color={accent} size={16} />
        <View style={styles.emblemRow}>
          <AscendEmblem size={64} />
        </View>
        <Text style={[styles.overline, { color: accent }]}>{isRankUp ? 'RANK UP' : 'LEVEL UP'}</Text>
        <Text style={styles.headline}>
          {isRankUp ? celebration.rank.label : `Level ${celebration.level}`}
        </Text>
        <Text style={styles.subtitle}>
          {isRankUp
            ? `${celebration.rank.title} · Level ${celebration.level} reached`
            : `${celebration.rank.label} · ${celebration.rank.title}`}
        </Text>
        <View style={styles.rewardPill}>
          <AppIcon name="zap" size={14} color={theme.colors.success} strokeWidth={2} />
          <Text style={styles.rewardText}>+{celebration.amount} XP</Text>
        </View>
        <View style={styles.buttonWrap}>
          <PrimaryButton title="Continue" onPress={onDismiss} accessibilityLabel="Continue" />
        </View>
      </Animated.View>
    </View>
  );
}

/** Store-connected instance rendered once at the root navigator. */
export function ProgressionCelebrationOverlay() {
  const celebration = useProgressionStore((s) => s.celebration);
  const clearCelebration = useProgressionStore((s) => s.clearCelebration);
  if (!celebration) return null;
  return <LevelUpOverlay celebration={celebration} onDismiss={clearCelebration} />;
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: theme.colors.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.xl,
      zIndex: 60,
    },
    card: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.borderStrong,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      padding: theme.spacing.xxl,
      alignItems: 'center',
      elevation: theme.elevation.floating,
      shadowColor: '#000000',
      shadowOpacity: 0.25,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 10 },
    },
    emblemRow: { marginBottom: theme.spacing.md },
    overline: { ...theme.typography.mono, fontSize: 12, letterSpacing: 3 },
    headline: {
      ...theme.typography.display,
      letterSpacing: 2,
      color: theme.colors.textPrimary,
      marginTop: theme.spacing.sm,
      textAlign: 'center',
    },
    subtitle: {
      ...theme.typography.bodySmall,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.sm,
      textAlign: 'center',
    },
    rewardPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: theme.spacing.lg,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      borderRadius: theme.radius.pill,
      backgroundColor: theme.colors.successSoft,
    },
    rewardText: { ...theme.typography.label, color: theme.colors.success },
    buttonWrap: { alignSelf: 'stretch', marginTop: theme.spacing.xl },
  });
}

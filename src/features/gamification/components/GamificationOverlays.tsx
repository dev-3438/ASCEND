import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { AscendEmblem } from '@/components/system/AscendEmblem';
import { CornerBrackets, RarityBadge } from '@/components/system/SystemUI';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { useGamificationStore } from '@/stores/gamificationStore';
import type { GamificationCelebration } from '@/types/gamification';

function iconFor(kind: GamificationCelebration['kind']): AppIconName {
  switch (kind) {
    case 'quest-completed': return 'target';
    case 'achievement-unlocked': return 'trophy';
    case 'streak-milestone': return 'zap';
    default: return 'medal';
  }
}

const KICKERS: Record<GamificationCelebration['kind'], string> = {
  'quest-completed': 'QUEST COMPLETE',
  'achievement-unlocked': 'ACHIEVEMENT UNLOCKED',
  'streak-milestone': 'STREAK MILESTONE',
  'milestone-unlocked': 'MILESTONE REACHED',
};

export function GamificationCelebrationOverlay() {
  const queue = useGamificationStore((s) => s.celebrations);
  const dismiss = useGamificationStore((s) => s.dismissCelebration);
  const current = queue[0];
  if (!current) return null;
  return <CelebrationCard key={current.id} celebration={current} onDismiss={() => dismiss(current.id)} />;
}

function CelebrationCard({ celebration, onDismiss }: { celebration: GamificationCelebration; onDismiss: () => void }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(reduceMotion ? 1 : 0.92);
  const opacity = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withTiming(1, { duration: 200 });
    scale.value = withSpring(1, { damping: 16, stiffness: 170 });
  }, [opacity, scale, reduceMotion]);

  const animated = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  const accent = celebration.pathId ? theme.pathColors[celebration.pathId].main : theme.colors.gold;

  return (
    <View style={styles.backdrop} accessibilityViewIsModal accessibilityLabel={`${KICKERS[celebration.kind]}: ${celebration.title}`}>
      <Animated.View style={[styles.card, animated]}>
        <CornerBrackets color={accent} size={16} />
        <AscendEmblem size={56} />
        <View style={styles.iconRow}>
          <AppIcon name={iconFor(celebration.kind)} size={16} color={accent} strokeWidth={2} />
          <Text style={[styles.kicker, { color: accent }]}>{KICKERS[celebration.kind]}</Text>
        </View>
        <Text style={styles.headline}>{celebration.title}</Text>
        <Text style={styles.description}>{celebration.description}</Text>
        {celebration.rarity ? (
          <View style={styles.rarityRow}><RarityBadge rarity={celebration.rarity} /></View>
        ) : null}
        <View style={styles.buttonWrap}>
          <PrimaryButton title="Continue" onPress={onDismiss} accessibilityLabel="Continue" />
        </View>
      </Animated.View>
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: theme.colors.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing.xl,
      zIndex: 61,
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
      shadowColor: theme.colors.glow,
      shadowOpacity: 0.3,
      shadowRadius: 22,
      shadowOffset: { width: 0, height: 8 },
    },
    iconRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.lg },
    kicker: { ...theme.typography.mono, fontSize: 12, letterSpacing: 3 },
    headline: { ...theme.typography.titleLarge, letterSpacing: 0.4, color: theme.colors.textPrimary, marginTop: theme.spacing.sm, textAlign: 'center' },
    description: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: theme.spacing.sm, textAlign: 'center' },
    rarityRow: { marginTop: theme.spacing.md },
    buttonWrap: { alignSelf: 'stretch', marginTop: theme.spacing.xl },
  });
}

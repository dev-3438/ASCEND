import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';
import { useProgressionStore } from '@/stores/progressionStore';
import type { EducationLevel } from '@/types/player';

const LEVELS: readonly { id: EducationLevel; title: string; description: string }[] = [
  { id: 'school', title: 'School', description: 'Classes, boards and school subjects' },
  { id: 'diploma', title: 'Diploma', description: 'Polytechnic and diploma courses' },
  { id: 'undergraduate', title: 'Undergraduate', description: 'Bachelor’s degrees (B.Tech, B.Sc, B.Com…)' },
  { id: 'postgraduate', title: 'Postgraduate', description: 'Master’s degrees and beyond' },
  { id: 'other', title: 'Other / self-learning', description: 'Any other learning journey' },
];

/** ASCEND serves every student — education level is a choice, never an assumption. */
export default function OnboardingEducationScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const educationLevel = useProgressionStore((s) => s.player.educationLevel);
  const setEducationLevel = useProgressionStore((s) => s.setEducationLevel);

  return (
    <AppScreen scroll>
      <AppHeader title="Your education" subtitle="Step 2 of 4 · Where are you in your journey?" showBack />
      <View style={styles.stack}>
        {LEVELS.map((level) => {
          const selected = educationLevel === level.id;
          return (
            <Pressable
              key={level.id}
              onPress={() => setEducationLevel(level.id)}
              accessibilityRole="radio"
              accessibilityState={{ selected, checked: selected }}
              accessibilityLabel={`${level.title} education level`}
              style={({ pressed }) => [pressed && styles.pressed]}
            >
              <SystemCard
                style={[
                  styles.card,
                  selected && { borderColor: theme.colors.primary, backgroundColor: theme.colors.primarySoft },
                ]}
              >
                <View style={styles.row}>
                  <View style={[styles.iconWrap, { backgroundColor: theme.colors.surfaceSecondary }]}>
                    <AppIcon name="book" size={20} color={selected ? theme.colors.primary : theme.colors.textSecondary} />
                  </View>
                  <View style={styles.texts}>
                    <Text style={styles.title}>{level.title}</Text>
                    <Text style={styles.description}>{level.description}</Text>
                  </View>
                  {selected ? <AppIcon name="check" size={18} color={theme.colors.primary} /> : null}
                </View>
              </SystemCard>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.note}>Saved to your local player profile immediately.</Text>
      <PrimaryButton title="Continue" onPress={() => router.push('/onboarding/paths')} />
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    stack: { gap: theme.spacing.md, marginBottom: theme.spacing.lg },
    card: { padding: theme.spacing.md },
    pressed: { opacity: 0.85 },
    row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    texts: { flex: 1 },
    title: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    description: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    note: { ...theme.typography.caption, color: theme.colors.textMuted, marginBottom: theme.spacing.xl },
  });
}

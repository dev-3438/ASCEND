import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { SystemCard } from '@/components/ui/SystemCard';

export default function RegisterScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <AppScreen scroll edges={['top', 'left', 'right', 'bottom']}>
      <AppHeader title="Create account" subtitle="Registration arrives with authentication in Phase 2" showBack />
      <SystemCard style={styles.card}>
        <Text style={styles.body}>
          Phase 1 deliberately creates no fake registration. When accounts are added, this
          screen will collect email/password (or a provider sign-in) and then hand off to
          onboarding to build your player profile.
        </Text>
      </SystemCard>
      <View style={styles.actions}>
        <PrimaryButton title="Register — Phase 2" disabled accessibilityLabel="Registration unavailable in Phase 1" />
        <SecondaryButton title="Enter the Phase 1 demo" onPress={() => router.replace('/(tabs)')} />
        <SecondaryButton title="Back to sign in" onPress={() => router.back()} />
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { marginBottom: theme.spacing.xl },
    body: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
    actions: { gap: theme.spacing.md },
  });
}

import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AscendEmblem } from '@/components/system/AscendEmblem';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { SystemCard } from '@/components/ui/SystemCard';
import { AppIcon } from '@/components/system/AppIcon';

/**
 * Route scaffold only — Phase 1 has no authentication and creates no fake
 * account flow. Real sign-in arrives with the backend phase.
 */
export default function LoginScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <AppScreen scroll edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.centerTop}>
        <AscendEmblem size={84} />
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign-in is planned for Phase 2.</Text>
      </View>

      <SystemCard style={styles.card}>
        <View style={styles.row}>
          <View style={[styles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
            <AppIcon name="info" size={20} color={theme.colors.primary} />
          </View>
          <Text style={styles.body}>
            No account exists in this foundation build, so there is nothing to sign in with yet.
            This route is in place so authentication can drop in later without restructuring
            navigation.
          </Text>
        </View>
      </SystemCard>

      <View style={styles.actions}>
        <PrimaryButton title="Sign in — Phase 2" disabled accessibilityLabel="Sign in unavailable in Phase 1" />
        <SecondaryButton
          title="Enter the Phase 1 demo"
          onPress={() => router.replace('/(tabs)')}
          accessibilityLabel="Enter the Phase 1 demo"
        />
        <SecondaryButton
          title="Create account — Phase 2"
          onPress={() => router.push('/(auth)/register')}
        />
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    centerTop: { alignItems: 'center', marginTop: theme.spacing.xxxl, marginBottom: theme.spacing.xxl },
    title: { ...theme.typography.titleLarge, color: theme.colors.textPrimary, marginTop: theme.spacing.xl },
    subtitle: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
    card: { marginBottom: theme.spacing.xl },
    row: { flexDirection: 'row', gap: theme.spacing.md },
    iconWrap: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, flex: 1 },
    actions: { gap: theme.spacing.md },
  });
}

import { useMemo, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { useProgressionStore } from '@/stores/progressionStore';
import { validateUsername } from '@/utils/username';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { AvatarPicker } from '@/features/player/components/AvatarPicker';

/** Step 1 now writes to the local player profile (Phase 2 — stored on-device only). */
export default function OnboardingPlayerScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const player = useProgressionStore((s) => s.player);
  const updateUsername = useProgressionStore((s) => s.updateUsername);
  const updateAvatar = useProgressionStore((s) => s.updateAvatar);

  const [draftUsername, setDraftUsername] = useState(player.username);
  const [saveError, setSaveError] = useState<string | null>(null);
  const validation = validateUsername(draftUsername);
  const previewName = validation.normalized || player.username;

  const handleContinue = () => {
    const result = updateUsername(draftUsername);
    if (!result.ok) {
      setSaveError(result.error);
      return;
    }
    setSaveError(null);
    router.push('/onboarding/education');
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Create your player" subtitle="Step 1 of 4 · Player identity" showBack />

      <SystemCard style={styles.card}>
        <View style={styles.avatarRow}>
          <PlayerAvatar avatarId={player.avatarId} displayName={previewName} size={72} />
          <View style={styles.texts}>
            <Text style={styles.cardTitle}>Username & preset avatar</Text>
            <Text style={styles.body}>
              Pick the name other systems will know you by and a preset avatar. Saved locally
              in Phase 2 — accounts arrive later.
            </Text>
          </View>
        </View>
        <Text style={styles.editorLabel}>Username</Text>
        <TextInput
          value={draftUsername}
          onChangeText={(text) => {
            setDraftUsername(text);
            setSaveError(null);
          }}
          placeholder="e.g. aarav_dev"
          placeholderTextColor={theme.colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={24}
          accessibilityLabel="Username"
          style={styles.input}
        />
        <Text style={styles.inputHint}>
          3–20 characters · letters, numbers and underscores · must include a letter
        </Text>
        {validation.error && draftUsername.trim().length > 0 ? (
          <Text style={styles.inputError}>{validation.error}</Text>
        ) : null}
        {saveError ? (
          <Text style={styles.inputError} accessibilityRole="alert">
            {saveError}
          </Text>
        ) : null}
      </SystemCard>

      <SectionHeader title="Choose your avatar" subtitle="Preset anime-inspired avatars" />
      <AvatarPicker selectedAvatarId={player.avatarId} onSelect={(id) => updateAvatar(id)} />

      <View style={styles.actions}>
        <PrimaryButton title="Continue" onPress={handleContinue} />
        <SecondaryButton title="Skip for now — view demo" onPress={() => router.replace('/(tabs)')} />
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    card: { marginBottom: theme.spacing.xxl },
    avatarRow: { flexDirection: 'row', gap: theme.spacing.lg, alignItems: 'center' },
    texts: { flex: 1 },
    cardTitle: { ...theme.typography.heading, color: theme.colors.textPrimary },
    body: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
    editorLabel: { ...theme.typography.label, color: theme.colors.textPrimary, marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm },
    input: {
      backgroundColor: theme.colors.surfaceSecondary,
      borderColor: theme.colors.borderStrong,
      borderWidth: 1,
      borderRadius: theme.radius.md,
      paddingHorizontal: theme.spacing.lg,
      paddingVertical: theme.spacing.md,
      ...theme.typography.body,
      color: theme.colors.textPrimary,
    },
    inputHint: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.sm },
    inputError: { ...theme.typography.bodySmall, color: theme.colors.danger, marginTop: theme.spacing.sm },
    actions: { gap: theme.spacing.md, marginTop: theme.spacing.xxl },
  });
}

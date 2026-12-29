/**
 * Cloud Account (Phase 5).
 *
 * Optional Supabase-backed sync. The app is fully functional offline/local;
 * signing in adds multi-device cloud sync, first-login migration of the
 * existing local data, and server-authoritative progression. Unconfigured
 * builds (no EXPO_PUBLIC_* env vars) show an honest "not configured" state.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';

import { AppHeader } from '@/components/ui/AppHeader';
import { AppScreen } from '@/components/ui/AppScreen';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { deleteCloudAccount, getCloudSyncStatus, syncNow, type CloudSyncStatus } from '@/services/cloudSyncService';
import { onCloudAuthChange, signInWithPassword, signOutCloud, signUpWithPassword } from '@/services/supabaseClient';
import { formatDateTime } from '@/utils/dates';

export default function CloudAccountScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [status, setStatus] = useState<CloudSyncStatus | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setStatus(await getCloudSyncStatus());
    } catch {
      setStatus(null);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return onCloudAuthChange(() => {
      void refresh();
    });
  }, [refresh]);

  const run = async (key: string, action: () => Promise<void>) => {
    setError(null);
    setNotice(null);
    setBusy(key);
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong.');
    } finally {
      setBusy(null);
      void refresh();
    }
  };

  const handleSignIn = () =>
    run('sign-in', async () => {
      if (!email.trim() || !password) throw new Error('Enter your email and password.');
      await signInWithPassword(email, password);
      setPassword('');
      setNotice('Signed in. Your local data will migrate/sync in the background.');
      void syncNow();
    });

  const handleSignUp = () =>
    run('sign-up', async () => {
      if (!email.trim() || password.length < 6) throw new Error('Enter an email and a password of at least 6 characters.');
      const session = await signUpWithPassword(email, password);
      if (!session) {
        setNotice('Account created. Confirm via the email we sent, then sign in.');
      } else {
        setPassword('');
        setNotice('Account created and signed in. Sync starting…');
        void syncNow();
      }
    });

  const handleSignOut = () =>
    run('sign-out', async () => {
      await signOutCloud();
      setNotice('Signed out. Local data on this device is unchanged.');
    });

  const handleSync = () =>
    run('sync', async () => {
      await syncNow();
      setNotice('Sync complete.');
    });

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete cloud account?',
      'This permanently deletes your cloud account, progression, records and evidence files. Local data on this device stays as a local-only profile.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete forever',
          style: 'destructive',
          onPress: () =>
            void run('delete', async () => {
              await deleteCloudAccount();
              setNotice('Cloud account deleted. You are signed out; local mode continues.');
            }),
        },
      ],
    );
  };

  const configured = status?.configured ?? false;
  const signedIn = status?.signedIn ?? false;

  return (
    <AppScreen scroll>
      <AppHeader title="Cloud Account" subtitle="Optional sync across devices" showBack />
      <View style={styles.body}>
        <SectionHeader title="Status" subtitle="ASCEND works fully offline — cloud is additive" />
        <SystemCard style={styles.cardPad}>
          {!status ? (
            <Text style={styles.text}>Checking cloud status…</Text>
          ) : !configured ? (
            <Text style={styles.text}>
              Cloud sync is not configured in this build. Set EXPO_PUBLIC_SUPABASE_URL,
              EXPO_PUBLIC_SUPABASE_ANON_KEY and EXPO_PUBLIC_API_URL (see .env.example) to enable it.
              The app remains in local mode.
            </Text>
          ) : signedIn ? (
            <View>
              <Text style={styles.text}>Signed in as {status.email ?? 'cloud user'}.</Text>
              <Text style={styles.meta}>
                {status.lastSyncAt ? `Last synced ${formatDateTime(status.lastSyncAt)}` : 'Not synced yet on this device.'}
              </Text>
              {status.lastError ? <Text style={styles.errorText}>Last sync error: {status.lastError}</Text> : null}
              <Text style={styles.meta}>
                Progress, quests and records are reconciled against the server after every sync — the server
                ledger is authoritative, and your local copy is updated from it.
              </Text>
            </View>
          ) : (
            <Text style={styles.text}>
              Not signed in. Sign in to sync this device with your cloud account. Existing local progress
              migrates safely on first sign-in (rewards are recomputed and verified server-side).
            </Text>
          )}
        </SystemCard>

        {configured && !signedIn ? (
          <>
            <SectionHeader title="Sign in" subtitle="Email + password via Supabase Auth" />
            <SystemCard style={styles.cardPad}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={theme.colors.textMuted}
                accessibilityLabel="Email"
              />
              <Text style={styles.label}>Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="••••••••"
                placeholderTextColor={theme.colors.textMuted}
                accessibilityLabel="Password"
              />
              <View style={styles.buttonGap}>
                <PrimaryButton title="Sign in" onPress={handleSignIn} loading={busy === 'sign-in'} disabled={busy !== null} />
              </View>
              <View style={styles.buttonGap}>
                <PrimaryButton title="Create account" onPress={handleSignUp} loading={busy === 'sign-up'} disabled={busy !== null} />
              </View>
            </SystemCard>
          </>
        ) : null}

        {configured && signedIn ? (
          <>
            <SectionHeader title="Sync" subtitle="Push local changes, then pull server state" />
            <SystemCard style={styles.cardPad}>
              <PrimaryButton title="Sync now" onPress={handleSync} loading={busy === 'sync'} disabled={busy !== null} />
              <View style={styles.buttonGap}>
                <PrimaryButton title="Sign out" onPress={handleSignOut} loading={busy === 'sign-out'} disabled={busy !== null} />
              </View>
              <Text style={styles.meta}>
                Signing out keeps everything on this device. Sign back in on any device to continue syncing.
              </Text>
            </SystemCard>

            <SectionHeader title="Danger zone" subtitle="Irreversible server-side erasure" />
            <SystemCard style={styles.cardPad}>
              <Text style={styles.text}>
                Delete your cloud account and all associated data (progression, records, evidence files).
                This cannot be undone.
              </Text>
              <Pressable
                onPress={handleDeleteAccount}
                disabled={busy !== null}
                accessibilityRole="button"
                accessibilityLabel="Delete cloud account"
                style={({ pressed }) => [styles.dangerButton, pressed && styles.pressed]}
              >
                <Text style={styles.dangerText}>{busy === 'delete' ? 'Deleting…' : 'Delete cloud account'}</Text>
              </Pressable>
            </SystemCard>
          </>
        ) : null}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}

        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.push('/(tabs)/profile'))}
          accessibilityRole="button"
          accessibilityLabel="Back to profile"
          style={({ pressed }) => [styles.backLink, pressed && styles.pressed]}
        >
          <Text style={styles.backLinkText}>Back to profile</Text>
        </Pressable>
      </View>
    </AppScreen>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    body: { paddingHorizontal: 16, paddingBottom: 32, gap: 4 },
    cardPad: { padding: 16, gap: 10 },
    text: { color: theme.colors.textSecondary, fontSize: 14, lineHeight: 20 },
    meta: { color: theme.colors.textMuted, fontSize: 12, lineHeight: 17, marginTop: 6 },
    label: { color: theme.colors.textPrimary, fontSize: 13, fontWeight: '600', marginTop: 4 },
    input: {
      borderWidth: 1,
      borderColor: theme.colors.borderStrong,
      borderRadius: 10,
      backgroundColor: theme.colors.surfaceSecondary,
      color: theme.colors.textPrimary,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 15,
    },
    buttonGap: { marginTop: 10 },
    errorText: { color: theme.colors.danger, fontSize: 13, lineHeight: 18, marginTop: 10 },
    noticeText: { color: theme.colors.success, fontSize: 13, lineHeight: 18, marginTop: 10 },
    dangerButton: {
      marginTop: 12,
      borderWidth: 1,
      borderColor: theme.colors.danger,
      borderRadius: 10,
      paddingVertical: 11,
      alignItems: 'center',
    },
    dangerText: { color: theme.colors.danger, fontSize: 14, fontWeight: '600' },
    backLink: { alignSelf: 'center', marginTop: 18, paddingVertical: 8, paddingHorizontal: 12 },
    backLinkText: { color: theme.colors.primary, fontSize: 14, fontWeight: '600' },
    pressed: { opacity: 0.65 },
  });
}

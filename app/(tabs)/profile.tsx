import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { ThemePreference } from '@/types/theme';
import { PATH_ORDER } from '@/constants/paths';
import { PHASE_LABEL } from '@/constants/app';
import { useProgressionStore } from '@/stores/progressionStore';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { useGamificationStore } from '@/stores/gamificationStore';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { currentStreakOn } from '@/services/gamificationService';
import { toDateKey } from '@/utils/dates';
import { NOTIFICATION_CATEGORY_LABELS } from '@/features/gamification/components/NotificationPanels';
import type { NotificationCategory } from '@/types/gamification';
import { toPathViewModel } from '@/services/playerSelectors';
import { formatDate, formatDateTime, formatRelativeTime } from '@/utils/dates';
import { getCloudSyncStatus, type CloudSyncStatus } from '@/services/cloudSyncService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { DemoNotice } from '@/components/ui/DemoNotice';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { PlayerStatusCard } from '@/features/player/components/PlayerStatusCard';
import { AvatarPicker } from '@/features/player/components/AvatarPicker';
import { PathToggleRow } from '@/features/progression/components/PathToggleRow';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { AscendEmblem } from '@/components/system/AscendEmblem';

const THEME_OPTIONS: readonly {
  id: ThemePreference;
  label: string;
  description: string;
  icon: AppIconName;
}[] = [
  { id: 'dark', label: 'Dark', description: 'ASCEND system interface', icon: 'moon' },
  { id: 'light', label: 'Light', description: 'Bright, high-readability', icon: 'sun' },
  { id: 'system', label: 'System', description: 'Follows your Android theme', icon: 'device' },
];

export default function ProfileScreen() {
  const { theme, preference, resolvedScheme, setPreference } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const player = useProgressionStore((s) => s.player);
  const updateUsername = useProgressionStore((s) => s.updateUsername);
  const updateAvatar = useProgressionStore((s) => s.updateAvatar);
  const setPathEnabled = useProgressionStore((s) => s.setPathEnabled);
  const resetToDemoSeed = useProgressionStore((s) => s.resetToDemoSeed);

  const [editingUsername, setEditingUsername] = useState(false);
  const [draftUsername, setDraftUsername] = useState(player.username);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<CloudSyncStatus | null>(null);
  useEffect(() => {
    void getCloudSyncStatus().then(setCloudStatus).catch(() => undefined);
  }, []);

  const stats = player.statistics;
  const achievementsRecordCount = useAchievementsStore((s) => s.records.length);
  const gamStreak = useGamificationStore((s) => s.streak);
  const gamCounters = useGamificationStore((s) => s.counters);
  const systemUnlockCount = useGamificationStore((s) => s.achievementUnlocks.length);
  const milestoneCount = useGamificationStore((s) => s.milestoneUnlocks.length);
  const notifPrefs = useNotificationsStore((s) => s.prefs);
  const setNotifPref = useNotificationsStore((s) => s.setPref);
  const effectiveCurrentStreak = gamStreak.currentStreak > 0 ? currentStreakOn(gamStreak, toDateKey(new Date())) : stats.currentStreak;
  const effectiveLongestStreak = gamStreak.currentStreak > 0 ? gamStreak.longestStreak : Math.max(stats.longestStreak, gamStreak.longestStreak);

  const beginEditUsername = () => {
    setDraftUsername(player.username);
    setUsernameError(null);
    setEditingUsername(true);
  };

  const saveUsername = () => {
    const result = updateUsername(draftUsername);
    if (result.ok) {
      setEditingUsername(false);
      setUsernameError(null);
    } else {
      setUsernameError(result.error);
    }
  };

  const handleReset = () => {
    if (!confirmingReset) {
      setConfirmingReset(true);
      return;
    }
    resetToDemoSeed();
    setConfirmingReset(false);
    setEditingUsername(false);
  };

  const statRows: readonly { label: string; value: string }[] = [
    { label: 'Account created', value: formatDate(player.createdAt) },
    { label: 'Total activities', value: String(stats.totalActivities) },
    { label: 'Current streak', value: `${effectiveCurrentStreak} day${effectiveCurrentStreak === 1 ? '' : 's'}` },
    { label: 'Longest streak', value: `${effectiveLongestStreak} day${effectiveLongestStreak === 1 ? '' : 's'}` },
    { label: 'Achievements unlocked', value: String(systemUnlockCount) },
    { label: 'Achievements recorded', value: String(achievementsRecordCount) },
    { label: 'Quests claimed', value: String(gamCounters.QUESTS_CLAIMED ?? 0) },
    { label: 'Milestones reached', value: String(milestoneCount) },
    { label: 'Last active', value: stats.lastActiveAt ? `${formatRelativeTime(stats.lastActiveAt)} · ${formatDateTime(stats.lastActiveAt)}` : 'Never' },
  ];

  return (
    <AppScreen scroll>
      <AppHeader title="Profile" subtitle="Player identity and preferences" />
      <DemoNotice />
      <PlayerStatusCard player={player} />

      <View style={styles.section}>
        <SectionHeader title="Identity" subtitle="Change how other systems will address you" />
        <SystemCard style={styles.cardPad}>
          <View style={styles.identityBlock}>
            <Pressable
              onPress={beginEditUsername}
              accessibilityRole="button"
              accessibilityLabel="Edit avatar and username"
              style={({ pressed }) => [pressed && styles.avatarPressed]}
            >
              <PlayerAvatar avatarId={player.avatarId} displayName={player.username} size={72} />
            </Pressable>
            <View style={styles.identityTexts}>
              <Text style={styles.identityName} numberOfLines={1}>
                {player.username}
              </Text>
              <Text style={styles.identitySub}>Tap the avatar to edit your username</Text>
            </View>
          </View>

          {editingUsername ? (
            <View style={styles.editor}>
              <Text style={styles.editorLabel}>New username</Text>
              <TextInput
                value={draftUsername}
                onChangeText={(text) => {
                  setDraftUsername(text);
                  setUsernameError(null);
                }}
                placeholder="3–20 chars, letters/numbers/_"
                placeholderTextColor={theme.colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                maxLength={24}
                accessibilityLabel="New username"
                style={styles.input}
              />
              <Text style={styles.inputHint}>
                3–20 characters · letters, numbers and underscores · must include a letter
              </Text>
              {usernameError ? (
                <Text style={styles.inputError} accessibilityRole="alert">
                  {usernameError}
                </Text>
              ) : null}
              <View style={styles.editorActions}>
                <View style={styles.editorBtn}>
                  <PrimaryButton title="Save username" onPress={saveUsername} />
                </View>
                <View style={styles.editorBtn}>
                  <Pressable
                    onPress={() => {
                      setEditingUsername(false);
                      setDraftUsername(player.username);
                      setUsernameError(null);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Cancel editing username"
                    style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                  >
                    <Text style={styles.cancelText}>Cancel</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={beginEditUsername}
              accessibilityRole="button"
              accessibilityLabel="Edit username"
              style={({ pressed }) => [styles.editRow, pressed && styles.pressed]}
            >
              <Text style={styles.editRowText}>Edit username</Text>
              <AppIcon name="chevronRight" size={18} color={theme.colors.primary} />
            </Pressable>
          )}

          <View style={styles.divider} />
          <Text style={styles.pickerLabel}>Preset avatar</Text>
          <AvatarPicker selectedAvatarId={player.avatarId} onSelect={(id) => updateAvatar(id)} />
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader
          title="Progression Paths"
          subtitle="Individual levels · disabled paths keep XP but earn nothing"
        />
        <SystemCard style={styles.cardPad}>
          {PATH_ORDER.map((pathId) => (
            <PathToggleRow
              key={pathId}
              path={toPathViewModel(player, pathId)}
              onToggle={(enabled) => setPathEnabled(pathId, enabled)}
            />
          ))}
          <Text style={styles.note}>
            Toggling a path never deletes its XP — it only stops new rewards until re-enabled.
          </Text>
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Statistics" subtitle="Stored locally with your player profile" />
        <SystemCard style={styles.cardPad}>
          {statRows.map((row) => (
            <View key={row.label} style={styles.statRow}>
              <Text style={styles.statLabel}>{row.label}</Text>
              <Text style={styles.statValue}>{row.value}</Text>
            </View>
          ))}
          <Pressable
            onPress={() => router.push('/activity-history')}
            accessibilityRole="button"
            accessibilityLabel="View progression history"
            style={({ pressed }) => [styles.historyRow, pressed && styles.pressed]}
          >
            <View style={[styles.rowIcon, { backgroundColor: theme.colors.primarySoft }]}>
              <AppIcon name="clock" size={18} color={theme.colors.primary} />
            </View>
            <View style={styles.rowTexts}>
              <Text style={styles.rowTitle}>Progression history</Text>
              <Text style={styles.rowSub}>Every XP transaction, with reversals</Text>
            </View>
            <AppIcon name="chevronRight" size={18} color={theme.colors.textMuted} />
          </Pressable>
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader
          title="Appearance"
          subtitle={`Theme preference · currently showing ${resolvedScheme} mode`}
        />
        <SystemCard style={styles.cardPad}>
          <View style={styles.themeList}>
            {THEME_OPTIONS.map((option) => {
              const selected = preference === option.id;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setPreference(option.id)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected, checked: selected }}
                  accessibilityLabel={`${option.label} theme`}
                  style={({ pressed }) => [
                    styles.themeRow,
                    selected && styles.themeRowSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.themeIcon,
                      selected && { backgroundColor: theme.colors.primarySoft },
                    ]}
                  >
                    <AppIcon
                      name={option.icon}
                      size={20}
                      color={selected ? theme.colors.primary : theme.colors.textSecondary}
                    />
                  </View>
                  <View style={styles.themeTexts}>
                    <Text style={styles.themeLabel}>{option.label}</Text>
                    <Text style={styles.themeDescription}>{option.description}</Text>
                  </View>
                  {selected ? <AppIcon name="check" size={18} color={theme.colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={styles.themeNote}>
            Your choice is saved on this device and applies instantly to every screen.
          </Text>
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Notifications" subtitle="In-app only — no push infrastructure" actionLabel="Open centre" onActionPress={() => router.push('/notifications')} />
        <SystemCard style={styles.cardPad}>
          {(Object.keys(NOTIFICATION_CATEGORY_LABELS) as NotificationCategory[]).map((cat) => {
            const enabled = notifPrefs[cat] !== false;
            return (
              <View key={cat} style={styles.prefRow}>
                <Text style={styles.prefLabel}>{NOTIFICATION_CATEGORY_LABELS[cat]}</Text>
                <Pressable
                  onPress={() => setNotifPref(cat, !enabled)}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: enabled }}
                  accessibilityLabel={`${NOTIFICATION_CATEGORY_LABELS[cat]} notifications ${enabled ? 'on' : 'off'}`}
                  hitSlop={4}
                  style={({ pressed }) => [pressed && styles.pressed]}
                >
                  <View style={[styles.prefTrack, { backgroundColor: enabled ? theme.colors.primary : theme.colors.surfaceSecondary, borderColor: enabled ? theme.colors.primary : theme.colors.borderStrong }]}>
                    <View style={[styles.prefKnob, enabled ? styles.prefKnobOn : styles.prefKnobOff]} />
                  </View>
                </Pressable>
              </View>
            );
          })}
          <Text style={styles.note}>Preferences apply to new notifications only. Existing history stays in the notification centre.</Text>
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Player Setup" subtitle="Onboarding screens update the same local profile" />
        <SystemCard style={styles.cardPad}>
          <SettingsRow
            icon="user"
            title="Player profile"
            description="Username and avatar"
            onPress={() => router.push('/onboarding/player')}
          />
          <SettingsRow
            icon="book"
            title="Education level"
            description="School, diploma, UG, PG and beyond"
            onPress={() => router.push('/onboarding/education')}
          />
          <SettingsRow
            icon="chart"
            title="Progression paths"
            description="Choose which paths to level"
            onPress={() => router.push('/onboarding/paths')}
            last
          />
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Cloud Account" subtitle="Optional multi-device sync — local mode works without it" />
        <SystemCard style={styles.cardPad}>
          <SettingsRow
            icon="lock"
            title="Cloud account"
            description={
              !cloudStatus || !cloudStatus.configured
                ? 'Not configured in this build'
                : cloudStatus.email ?? 'Sign in to sync across devices'
            }
            onPress={() => router.push('/cloud-account')}
            last
          />
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SystemCard accessibilityLabel={`ASCEND ${PHASE_LABEL} demo build`}>
          <View style={styles.aboutRow}>
            <AscendEmblem size={44} />
            <View style={styles.aboutTexts}>
              <Text style={styles.aboutTitle}>ASCEND</Text>
              <Text style={styles.aboutBody}>
                {PHASE_LABEL} · v1.0.0 demo · Local progression only — no account or sync yet.
              </Text>
            </View>
          </View>
          <Pressable
            onPress={handleReset}
            accessibilityRole="button"
            accessibilityLabel="Reset demo progress"
            style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
          >
            <Text style={styles.resetText}>
              {confirmingReset ? 'Tap again to reset demo progress' : 'Reset demo progress'}
            </Text>
          </Pressable>
        </SystemCard>
      </View>
    </AppScreen>
  );
}

function SettingsRow({
  icon,
  title,
  description,
  onPress,
  last = false,
}: {
  icon: AppIconName;
  title: string;
  description: string;
  onPress: () => void;
  last?: boolean;
}) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [styles.settingsRow, !last && styles.settingsBorder, pressed && styles.pressed]}
    >
      <View style={styles.themeIcon}>
        <AppIcon name={icon} size={19} color={theme.colors.textSecondary} />
      </View>
      <View style={styles.themeTexts}>
        <Text style={styles.themeLabel}>{title}</Text>
        <Text style={styles.themeDescription}>{description}</Text>
      </View>
      <AppIcon name="chevronRight" size={18} color={theme.colors.textMuted} />
    </Pressable>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    section: { marginTop: theme.spacing.xxl },
    cardPad: { padding: theme.spacing.sm },
    pressed: { opacity: 0.75 },
    avatarPressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
    identityBlock: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.lg,
      padding: theme.spacing.md,
    },
    identityTexts: { flex: 1 },
    identityName: { ...theme.typography.heading, color: theme.colors.textPrimary },
    identitySub: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 3 },
    editor: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
    editorLabel: { ...theme.typography.label, color: theme.colors.textPrimary, marginBottom: theme.spacing.sm },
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
    editorActions: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.lg },
    editorBtn: { flex: 1 },
    cancelBtn: {
      minHeight: 52,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSecondary,
    },
    cancelText: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    editRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.md,
    },
    editRowText: { ...theme.typography.label, color: theme.colors.primary, fontSize: 15 },
    divider: { height: 1, backgroundColor: theme.colors.border, marginHorizontal: theme.spacing.md, marginVertical: theme.spacing.sm },
    pickerLabel: {
      ...theme.typography.label,
      color: theme.colors.textPrimary,
      paddingHorizontal: theme.spacing.md,
      marginBottom: theme.spacing.md,
      marginTop: theme.spacing.sm,
    },
    note: { ...theme.typography.caption, color: theme.colors.textMuted, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.sm },
    prefRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
    prefLabel: { ...theme.typography.label, color: theme.colors.textPrimary },
    prefTrack: { width: 46, height: 26, borderRadius: 13, borderWidth: 1, justifyContent: 'center', paddingHorizontal: 2 },
    prefKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
    prefKnobOn: { alignSelf: 'flex-end' },
    prefKnobOff: { alignSelf: 'flex-start' },
    statRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'baseline',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: theme.colors.border,
    },
    statLabel: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
    statValue: { ...theme.typography.label, color: theme.colors.textPrimary, textAlign: 'right', flexShrink: 1 },
    historyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.md,
    },
    rowIcon: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    rowTexts: { flex: 1 },
    rowTitle: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    rowSub: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 1 },
    themeList: { gap: theme.spacing.xs },
    themeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      padding: theme.spacing.md,
      borderRadius: theme.radius.md,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    themeRowSelected: {
      backgroundColor: theme.colors.surfaceSecondary,
      borderColor: theme.colors.primary,
    },
    themeIcon: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.sm,
      backgroundColor: theme.colors.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    themeTexts: { flex: 1 },
    themeLabel: { ...theme.typography.label, fontSize: 15, color: theme.colors.textPrimary },
    themeDescription: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 1 },
    themeNote: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.md, paddingHorizontal: theme.spacing.sm },
    settingsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: theme.spacing.md,
      padding: theme.spacing.md,
    },
    settingsBorder: { borderBottomWidth: 1, borderBottomColor: theme.colors.border },
    aboutRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
    aboutTexts: { flex: 1 },
    aboutTitle: { ...theme.typography.heading, color: theme.colors.textPrimary, letterSpacing: 2 },
    aboutBody: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
    resetBtn: {
      marginTop: theme.spacing.lg,
      alignSelf: 'flex-start',
      paddingHorizontal: theme.spacing.md,
      paddingVertical: theme.spacing.sm,
      borderRadius: theme.radius.pill,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors.surfaceSecondary,
    },
    resetText: { ...theme.typography.caption, color: theme.colors.danger, fontWeight: '700' },
  });
}

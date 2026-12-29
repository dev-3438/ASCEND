import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import type { PathId } from '@/types/progression';
import { useProgressionStore } from '@/stores/progressionStore';
import { getPathProgress } from '@/services/playerSelectors';
import { formatNumber } from '@/utils/progress';
import { SystemCard } from '@/components/ui/SystemCard';
import { SystemWindow } from '@/components/system/SystemUI';
import { XPBar } from '@/components/ui/XPBar';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';

export function StatCell({ label, value, caption }: { label: string; value: string; caption?: string }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.statCell}>
      <Text style={styles.statValue} numberOfLines={1}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      {caption ? <Text style={styles.statCaption}>{caption}</Text> : null}
    </View>
  );
}

export function StatGrid({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <View style={styles.statGrid}>{children}</View>;
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export function NavRow({
  icon, title, subtitle, onPress, accent,
}: {
  icon: AppIconName; title: string; subtitle: string; onPress: () => void; accent?: string;
}) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} style={({ pressed }) => [pressed && styles.pressed]}>
      <SystemCard style={styles.navCard}>
        <View style={styles.navRow}>
          <View style={[styles.navIcon, { backgroundColor: accent ?? theme.colors.primarySoft }]}>
            <AppIcon name={icon} size={20} color={accent ? `${accent.slice(0, 7)}D9` : theme.colors.primary} />
          </View>
          <View style={styles.navTexts}>
            <Text style={styles.navTitle}>{title}</Text>
            <Text style={styles.navSubtitle} numberOfLines={2}>{subtitle}</Text>
          </View>
          <AppIcon name="chevronRight" size={18} color={theme.colors.textMuted} />
        </View>
      </SystemCard>
    </Pressable>
  );
}

export function PathXPInfo({ pathId, children }: { pathId: PathId; children?: ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const player = useProgressionStore((s) => s.player);
  const progress = getPathProgress(player, pathId);
  const color = theme.pathColors[pathId].main;
  return (
    <SystemWindow accent={color} accessibilityLabel={`${pathId} path level ${progress.level}, ${progress.totalXP} XP`}>
      <View style={styles.pathTop}>
        <View style={[styles.navIcon, { backgroundColor: theme.pathColors[pathId].soft }]}>
          <AppIcon name={PATH_ICONS[pathId]} size={20} color={color} />
        </View>
        <View style={styles.navTexts}>
          <Text style={styles.pathLevel}>Level {progress.level}</Text>
          <Text style={styles.navSubtitle}>{formatNumber(progress.totalXP)} XP · {formatNumber(progress.remainingXP)} to Level {progress.level + 1}</Text>
        </View>
      </View>
      <View style={styles.pathBar}>
        <XPBar xp={progress.currentLevelXP} xpToNextLevel={progress.xpToNextLevel} color={color} compact />
      </View>
      {!progress.enabled ? (
        <Text style={styles.disabledNote}>This path is disabled in Profile — records are kept, but no XP is awarded until it is enabled again.</Text>
      ) : null}
      {children}
    </SystemWindow>
  );
}

export function ErrorList({ errors }: { errors: readonly string[] }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (errors.length === 0) return null;
  return (
    <View style={styles.errorBox} accessibilityRole="alert">
      {errors.map((e) => (<Text key={e} style={styles.errorText}>• {e}</Text>))}
    </View>
  );
}

export function SuccessNote({ text }: { text: string | null }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (!text) return null;
  return (<View style={styles.successBox}><Text style={styles.successText}>{text}</Text></View>);
}

export function ConfirmDeleteButton({
  label = 'Delete record', onConfirm,
}: { label?: string; onConfirm: () => void }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [confirming, setConfirming] = useState(false);
  return (
    <Pressable
      onPress={() => { if (confirming) { onConfirm(); setConfirming(false); } else setConfirming(true); }}
      accessibilityRole="button"
      accessibilityLabel={confirming ? 'Confirm deletion' : label}
      style={({ pressed }) => [styles.deleteBtn, confirming && styles.deleteConfirm, pressed && styles.pressed]}
    >
      <AppIcon name="lock" size={16} color={theme.colors.danger} />
      <Text style={styles.deleteText}>{confirming ? 'Tap again to confirm deletion' : label}</Text>
    </Pressable>
  );
}

export function LoadingOrEmpty({
  hydrated, icon, title, message, children,
}: {
  hydrated: boolean; icon: AppIconName; title: string; message: string; children?: ReactNode;
}) {
  const { theme } = useTheme();
  if (!hydrated) {
    return (
      <View style={{ paddingVertical: theme.spacing.xxxl }}>
        <LoadingIndicator label="Loading your records…" size="large" />
      </View>
    );
  }
  return (
    <EmptyState icon={<AppIcon name={icon} size={26} color={theme.colors.primary} />} title={title} message={message}>
      {children}
    </EmptyState>
  );
}

export function FieldLabel({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

export function CardTitle({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <Text style={styles.cardTitle}>{children}</Text>;
}

export function MutedText({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return <Text style={styles.muted}>{children}</Text>;
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    statCell: { flexBasis: '47%', flexGrow: 1 },
    statValue: { ...theme.typography.monoLarge, fontSize: 20, color: theme.colors.textPrimary },
    statLabel: { ...theme.typography.monoSmall, fontSize: 9, color: theme.colors.textMuted, marginTop: 3 },
    statCaption: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: 2, lineHeight: 15 },
    statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xl },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.md, paddingVertical: theme.spacing.sm },
    infoLabel: { ...theme.typography.bodySmall, color: theme.colors.textSecondary, flex: 1 },
    infoValue: { ...theme.typography.mono, fontSize: 12, color: theme.colors.textPrimary, flex: 1, textAlign: 'right' },
    navCard: { padding: theme.spacing.lg },
    navRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    navIcon: { width: 42, height: 42, borderRadius: theme.radius.md, alignItems: 'center', justifyContent: 'center' },
    navTexts: { flex: 1 },
    navTitle: { ...theme.typography.label, fontSize: 15, letterSpacing: 0.3, color: theme.colors.textPrimary },
    navSubtitle: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    pressed: { opacity: 0.8 },
    pathTop: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
    pathLevel: { ...theme.typography.monoLarge, fontSize: 17, color: theme.colors.textPrimary },
    pathBar: { marginTop: theme.spacing.md },
    disabledNote: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: theme.spacing.md },
    errorBox: {
      backgroundColor: theme.colors.dangerSoft, borderWidth: 1, borderColor: theme.colors.danger,
      borderRadius: theme.radius.md, padding: theme.spacing.md, marginBottom: theme.spacing.lg,
    },
    errorText: { ...theme.typography.bodySmall, color: theme.colors.danger, marginBottom: 4 },
    successBox: {
      backgroundColor: theme.colors.successSoft, borderWidth: 1, borderColor: theme.colors.success,
      borderRadius: theme.radius.md, padding: theme.spacing.md, marginBottom: theme.spacing.lg,
    },
    successText: { ...theme.typography.bodySmall, color: theme.colors.success },
    deleteBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm,
      borderWidth: 1, borderColor: theme.colors.danger, borderRadius: theme.radius.md,
      paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.lg, marginTop: theme.spacing.lg,
      backgroundColor: theme.colors.dangerSoft,
    },
    deleteConfirm: { backgroundColor: theme.colors.danger },
    deleteText: { ...theme.typography.label, color: theme.colors.danger },
    fieldLabel: { ...theme.typography.label, color: theme.colors.textPrimary, marginBottom: theme.spacing.sm },
    cardTitle: { ...theme.typography.heading, letterSpacing: 0.4, color: theme.colors.textPrimary, marginBottom: theme.spacing.sm },
    muted: { ...theme.typography.bodySmall, color: theme.colors.textSecondary },
  });
}

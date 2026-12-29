import { useMemo, type ReactNode } from 'react';
import { StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';

/**
 * ASCEND System component kit — the shared visual language of the anime-RPG
 * redesign: bracketed holographic panels, technical dividers, mono system
 * labels and restrained glow. All colours resolve from theme tokens.
 */

export function rarityColor(theme: AppTheme, rarity: string): string {
  switch (rarity.toLowerCase()) {
    case 'common':
      return theme.colors.textMuted;
    case 'uncommon':
      return theme.colors.success;
    case 'rare':
      return theme.colors.primary;
    case 'epic':
      return theme.colors.purple;
    case 'legendary':
      return theme.colors.gold;
    default:
      return theme.colors.textSecondary;
  }
}

/** Four corner brackets framing a panel — the signature System window detail. */
export function CornerBrackets({ color, size = 12 }: { color: string; size?: number }) {
  const base = { position: 'absolute' as const, width: size, height: size, borderColor: color };
  return (
    <>
      <View pointerEvents="none" style={[base, { top: -1, left: -1, borderTopWidth: 2, borderLeftWidth: 2 }]} />
      <View pointerEvents="none" style={[base, { top: -1, right: -1, borderTopWidth: 2, borderRightWidth: 2 }]} />
      <View pointerEvents="none" style={[base, { bottom: -1, left: -1, borderBottomWidth: 2, borderLeftWidth: 2 }]} />
      <View pointerEvents="none" style={[base, { bottom: -1, right: -1, borderBottomWidth: 2, borderRightWidth: 2 }]} />
    </>
  );
}

interface SystemWindowProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Accent for brackets/top edge. Defaults to primary. */
  accent?: string;
  accessibilityLabel?: string;
}

/** Holographic panel window used for major status surfaces. */
export function SystemWindow({ children, style, accent, accessibilityLabel }: SystemWindowProps) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const line = accent ?? theme.colors.primary;
  return (
    <View style={[styles.window, style]} accessibilityLabel={accessibilityLabel}>
      <CornerBrackets color={line} />
      <View pointerEvents="none" style={[styles.topEdge, { backgroundColor: line }]} />
      {children}
    </View>
  );
}

/** Mono overline header with trailing technical line. */
export function SystemPanelHeader({ title, accent, right }: { title: string; accent?: string; right?: ReactNode }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const lineColor = accent ?? theme.colors.primary;
  return (
    <View style={styles.panelHeader}>
      <Text style={[styles.panelHeaderText, { color: lineColor }]} numberOfLines={1}>{title}</Text>
      <View style={[styles.panelHeaderRule, { backgroundColor: lineColor }]} />
      {right}
    </View>
  );
}

/** Hairline divider with a centre diamond node. */
export function SystemDivider({ accent }: { accent?: string }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const color = accent ?? theme.colors.border;
  return (
    <View style={styles.dividerRow} pointerEvents="none">
      <View style={[styles.dividerLine, { backgroundColor: color }]} />
      <View style={[styles.dividerDiamond, { borderColor: accent ?? theme.colors.borderStrong }]} />
      <View style={[styles.dividerLine, { backgroundColor: color }]} />
    </View>
  );
}

/** Rank chip (E-RANK … S-RANK) with tier tint. */
export function RankBadge({ label, tier }: { label: string; tier: string }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tint =
    tier === 'S' || tier === 'A'
      ? theme.colors.gold
      : tier === 'B'
        ? theme.colors.purple
        : tier === 'C'
          ? theme.colors.accentCyan
          : theme.colors.primary;
  return (
    <View style={[styles.rankBadge, { backgroundColor: `${tint}1F`, borderColor: tint }]} accessibilityLabel={`Rank ${label}`}>
      <AppIcon name="medal" size={12} color={tint} strokeWidth={2} />
      <Text style={[styles.rankBadgeText, { color: tint }]}>{label}</Text>
    </View>
  );
}

/** Labelled technical stat bar (mono label + animated fill). */
export function SystemStatBar({ label, value, ratio, color }: { label: string; value: string; ratio: number; color?: string }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.statBar}>
      <View style={styles.statBarRow}>
        <Text style={styles.statBarLabel}>{label}</Text>
        <Text style={[styles.statBarValue, color ? { color } : null]}>{value}</Text>
      </View>
      <ProgressBar progress={ratio} color={color} height={6} accessibilityLabel={`${label}: ${value}`} />
    </View>
  );
}

/** One compact System notification line, driven by real activity records. */
export function SystemNotificationRow({ icon, title, meta, accent, amountLabel, amountColor }: {
  icon: AppIconName;
  title: string;
  meta: string;
  accent?: string;
  amountLabel?: string;
  amountColor?: string;
}) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tint = accent ?? theme.colors.primary;
  return (
    <View style={styles.notifRow} accessibilityLabel={`${title}. ${meta}`}>
      <View style={[styles.notifIcon, { backgroundColor: `${tint}1F` }]}>
        <AppIcon name={icon} size={16} color={tint} />
      </View>
      <View style={styles.notifTexts}>
        <Text style={styles.notifTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.notifMeta} numberOfLines={1}>{meta}</Text>
      </View>
      {amountLabel ? (
        <Text style={[styles.notifAmount, { color: amountColor ?? theme.colors.success }]}>{amountLabel}</Text>
      ) : null}
    </View>
  );
}

/** Framed avatar: corner brackets + accent ring around any avatar tile. */
export function PlayerAvatarFrame({ children, accent, padding = 6 }: { children: ReactNode; accent?: string; padding?: number }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const line = accent ?? theme.colors.primary;
  return (
    <View style={[styles.avatarFrame, { padding }]}>
      <CornerBrackets color={line} size={10} />
      {children}
    </View>
  );
}

/** Rarity chip with the canonical rarity hue. */
export function RarityBadge({ rarity }: { rarity: string }) {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tint = rarityColor(theme, rarity);
  return (
    <View style={[styles.rarityBadge, { backgroundColor: `${tint}1F`, borderColor: tint }]} accessibilityLabel={`Rarity ${rarity}`}>
      <Text style={[styles.rarityText, { color: tint }]}>{rarity.toUpperCase()}</Text>
    </View>
  );
}

/** Neon call-to-action button (primary glow) / bordered secondary. */
export function NeonButton({ title, onPress, variant = 'primary', disabled, loading, accessibilityLabel }: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
}) {
  if (variant === 'secondary') {
    return <SecondaryButton title={title} onPress={onPress} disabled={disabled} loading={loading} accessibilityLabel={accessibilityLabel} />;
  }
  return <PrimaryButton title={title} onPress={onPress} disabled={disabled} loading={loading} accessibilityLabel={accessibilityLabel} />;
}

/**
 * Static technical background: fine grid, faint interface rings and a few
 * energy nodes. Rendered once behind screen content; never animated, never
 * intercepts touches. Opacity stays low so text remains dominant.
 */
export function SystemBackground() {
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const line = `${theme.colors.gridLine}14`;
  const ring = `${theme.colors.gridLine}1F`;
  const step = 56;
  const verticals: number[] = [];
  for (let x = step; x < width; x += step) verticals.push(x);
  const horizontals: number[] = [];
  for (let y = step; y < height; y += step) horizontals.push(y);
  const nodes: readonly { x: number; y: number }[] = [
    { x: width * 0.82, y: height * 0.12 },
    { x: width * 0.14, y: height * 0.3 },
    { x: width * 0.68, y: height * 0.52 },
    { x: width * 0.24, y: height * 0.74 },
    { x: width * 0.88, y: height * 0.86 },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {verticals.map((x) => (
          <Line key={`v${x}`} x1={x} y1={0} x2={x} y2={height} stroke={line} strokeWidth={1} />
        ))}
        {horizontals.map((y) => (
          <Line key={`h${y}`} x1={0} y1={y} x2={width} y2={y} stroke={line} strokeWidth={1} />
        ))}
        <Circle cx={width * 0.86} cy={height * 0.1} r={70} fill="none" stroke={ring} strokeWidth={1} />
        <Circle cx={width * 0.86} cy={height * 0.1} r={104} fill="none" stroke={ring} strokeWidth={1} />
        <Circle cx={width * 0.06} cy={height * 0.62} r={52} fill="none" stroke={ring} strokeWidth={1} />
        {nodes.map((n, i) => (
          <Circle key={i} cx={n.x} cy={n.y} r={2} fill={`${theme.colors.accentCyan}59`} />
        ))}
      </Svg>
    </View>
  );
}

function createStyles(theme: AppTheme) {
  return StyleSheet.create({
    window: {
      backgroundColor: theme.colors.surface,
      borderColor: theme.colors.borderStrong,
      borderWidth: 1,
      borderRadius: theme.radius.sm,
      padding: theme.spacing.lg,
      elevation: theme.elevation.card,
      shadowColor: theme.colors.glow,
      shadowOpacity: theme.isDark ? 0.14 : 0.08,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 2 },
    },
    topEdge: {
      position: 'absolute',
      top: 0,
      left: theme.spacing.lg,
      right: theme.spacing.lg,
      height: 2,
      opacity: 0.85,
    },
    panelHeader: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, marginBottom: theme.spacing.md },
    panelHeaderText: { ...theme.typography.monoSmall, fontSize: 12 },
    panelHeaderRule: { flex: 1, height: 1, opacity: 0.45 },
    dividerRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginVertical: theme.spacing.md },
    dividerLine: { flex: 1, height: 1 },
    dividerDiamond: { width: 7, height: 7, transform: [{ rotate: '45deg' }], borderWidth: 1, backgroundColor: 'transparent' },
    rankBadge: {
      flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start',
      paddingHorizontal: theme.spacing.sm, paddingVertical: 4,
      borderRadius: theme.radius.xs, borderWidth: 1,
    },
    rankBadgeText: { ...theme.typography.monoSmall, fontWeight: '700' },
    statBar: { marginBottom: theme.spacing.md },
    statBarRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 },
    statBarLabel: { ...theme.typography.monoSmall, color: theme.colors.textSecondary },
    statBarValue: { ...theme.typography.monoSmall, color: theme.colors.textPrimary },
    notifRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.sm },
    notifIcon: { width: 34, height: 34, borderRadius: theme.radius.xs, alignItems: 'center', justifyContent: 'center' },
    notifTexts: { flex: 1 },
    notifTitle: { ...theme.typography.mono, fontSize: 12, color: theme.colors.textPrimary },
    notifMeta: { ...theme.typography.monoSmall, color: theme.colors.textMuted, marginTop: 2 },
    notifAmount: { ...theme.typography.mono, fontSize: 12, fontWeight: '700' },
    avatarFrame: { alignSelf: 'flex-start' },
    rarityBadge: {
      flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
      paddingHorizontal: theme.spacing.sm, paddingVertical: 3,
      borderRadius: theme.radius.xs, borderWidth: 1,
    },
    rarityText: { ...theme.typography.monoSmall, fontSize: 10, fontWeight: '700' },
  });
}

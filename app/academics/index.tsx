import { useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '@/theme/useTheme';
import type { AppTheme } from '@/types/theme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useProgressionStore } from '@/stores/progressionStore';
import {
  buildTermEntries,
  getAcademicsSummary,
  getActiveScheme,
  getEffectiveTermCalculation,
  type AcademicsSnapshotLike,
} from '@/services/academicSelectors';
import { getPathProgress } from '@/services/playerSelectors';
import { formatRelativeTime } from '@/utils/dates';
import { formatNumber } from '@/utils/progress';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { XPBar } from '@/components/ui/XPBar';
import { AppIcon, type AppIconName } from '@/components/system/AppIcon';
import { PATH_ICONS } from '@/components/cards/PathCard';
import { BarChart } from '@/features/academics/components/BarChart';

function AnimatedSection({ index, children }: { index: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(360).delay(index * 70)}
      style={fullWidth}
    >
      {children}
    </Animated.View>
  );
}
const fullWidth = { width: '100%' as const };

function formatScore(value: number | null, decimals = 2): string {
  return value === null ? '—' : value.toFixed(decimals);
}

export default function AcademicsDashboardScreen() {
  const { theme } = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reduceMotion = useReducedMotion();

  const profile = useAcademicsStore((s) => s.profile);
  const terms = useAcademicsStore((s) => s.terms);
  const subjects = useAcademicsStore((s) => s.subjects);
  const schemes = useAcademicsStore((s) => s.schemes);
  const activeSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const history = useAcademicsStore((s) => s.history);

  const progressionPlayer = useProgressionStore((s) => s.player);
  const awardActivity = useProgressionStore((s) => s.awardActivity);

  const state: AcademicsSnapshotLike = useMemo(
    () => ({ profile, terms, subjects, schemes, activeSchemeId }),
    [profile, terms, subjects, schemes, activeSchemeId],
  );
  const summary = useMemo(() => getAcademicsSummary(state), [state]);
  const scheme = getActiveScheme(state);
  const pathProgress = getPathProgress(progressionPlayer, 'academics');
  const academicsColor = theme.pathColors.academics;

  const chartData = useMemo(() => {
    if (!scheme) return [];
    return buildTermEntries(state)
      .map((entry) => {
        const calc = getEffectiveTermCalculation(entry.term, entry.subjects, scheme);
        const value = calc.sgpa ?? calc.percentage;
        return value === null ? null : { label: entry.term.name, value };
      })
      .filter((point): point is { label: string; value: number } => point !== null);
  }, [state, scheme]);

  const scoreDecimals = scheme?.roundingDecimals ?? 2;
  const scoreMax = scheme?.kind === 'grade-points' ? 10 : 100;

  return (
    <AppScreen scroll>
      <AppHeader
        title="Academics"
        subtitle={profile ? profile.courseName : 'Your education, tracked properly'}
        showBack
        rightAction={
          <View style={[styles.iconWrap, { backgroundColor: academicsColor.soft }]}>
            <AppIcon name={PATH_ICONS.academics} size={20} color={academicsColor.main} />
          </View>
        }
      />

      {!profile ? (
        <>
          <EmptyState
            icon={<AppIcon name="book" size={28} color={theme.colors.primary} />}
            title="Set up your education profile"
            message="Tell ASCEND where you study and how your institution grades. Then add semesters and subjects — every number on this dashboard will come from your own records."
          >
            <View style={styles.emptyAction}>
              <PrimaryButton
                title="Set up education profile"
                onPress={() => router.push('/academics/profile')}
              />
            </View>
          </EmptyState>
        </>
      ) : (
        <>
          <AnimatedSection index={0}>
            <SystemCard accessibilityLabel={`${profile.courseName} at ${profile.institutionName}`}>
              <Text style={styles.courseTitle}>
                {profile.degreeType} · {profile.courseName}
              </Text>
              <Text style={styles.institution}>{profile.institutionName}</Text>
              <View style={styles.metaGrid}>
                {profile.branch ? <MetaItem label="Branch" value={profile.branch} /> : null}
                {profile.currentAcademicYear ? (
                  <MetaItem label="Academic year" value={profile.currentAcademicYear} />
                ) : null}
                {profile.currentTermLabel ? (
                  <MetaItem label="Current term" value={profile.currentTermLabel} />
                ) : null}
                <MetaItem label="Level" value={educationLevelLabel(profile.educationLevel)} />
              </View>
              <Text style={styles.schemeCaption}>
                Grading: {scheme?.name ?? 'Not configured'} · {profile.programStructure} program
              </Text>
            </SystemCard>
          </AnimatedSection>

          <AnimatedSection index={1}>
            <View style={styles.section}>
              <SectionHeader title="Path Progression" subtitle="XP is a game metric — never derived from grades" />
              <SystemCard>
                <View style={styles.pathRow}>
                  <Text style={styles.pathLevel}>Level {pathProgress.level}</Text>
                  <Text style={styles.pathXp}>
                    {formatNumber(pathProgress.totalXP)} XP · {formatNumber(pathProgress.remainingXP)} to Level {pathProgress.level + 1}
                  </Text>
                </View>
                <XPBar
                  xp={pathProgress.currentLevelXP}
                  xpToNextLevel={pathProgress.xpToNextLevel}
                  color={academicsColor.main}
                  compact
                />
                <View style={styles.studyAction}>
                  <PrimaryButton
                    title="Log study session · +10 XP"
                    disabled={!pathProgress.enabled}
                    onPress={() => awardActivity({ activityTemplateId: 'study-session' })}
                    accessibilityLabel="Log a study session and earn 10 academics XP"
                  />
                </View>
                {!pathProgress.enabled ? (
                  <Text style={styles.disabledNote}>
                    Academics path is disabled in Profile — XP rewards are paused, records are kept.
                  </Text>
                ) : null}
              </SystemCard>
            </View>
          </AnimatedSection>

          <AnimatedSection index={2}>
            <View style={styles.section}>
              <SectionHeader title="Performance Overview" subtitle="Calculated live from your marks" />
              <SystemCard>
                <View style={styles.statGrid}>
                  <StatCell
                    label={summary.currentTermScoreLabel}
                    value={formatScore(summary.currentTermScore, scoreDecimals)}
                    caption={summary.currentTerm?.name ?? 'No term yet'}
                  />
                  <StatCell
                    label={scheme?.kind === 'grade-points' ? 'CGPA' : 'Cumulative %'}
                    value={formatScore(summary.cgpa?.cgpa ?? summary.cgpa?.percentage ?? null, scoreDecimals)}
                    caption={
                      summary.cgpa?.convertedPercentage != null
                        ? `≈ ${formatScore(summary.cgpa.convertedPercentage, scoreDecimals)}% (your scheme's conversion)`
                        : 'Credit-weighted, never a plain average'
                    }
                  />
                  <StatCell
                    label="Completed terms"
                    value={`${summary.completedTerms}${summary.remainingTerms !== null ? ` / ${summary.totalTerms + summary.remainingTerms}` : ''}`}
                    caption={
                      summary.remainingTerms !== null
                        ? `${summary.remainingTerms} remaining`
                        : `${summary.totalTerms} added`
                    }
                  />
                  <StatCell
                    label="Credits earned"
                    value={`${formatNumber(summary.creditsEarned)} / ${formatNumber(summary.creditsAttempted)}`}
                    caption={
                      summary.creditsRemaining !== null
                        ? `${formatNumber(summary.creditsRemaining)} remaining of ${formatNumber(summary.requiredCreditsTotal ?? 0)} required`
                        : 'Attempted includes completed subjects'
                    }
                  />
                </View>
                {summary.cgpa != null && summary.cgpa.creditsIncluded === 0 ? (
                  <Text style={styles.noMarksNote}>
                    No finalized or complete subjects yet — add subjects and enter marks to see real results here.
                  </Text>
                ) : null}
              </SystemCard>
            </View>
          </AnimatedSection>

          <AnimatedSection index={3}>
            <View style={styles.section}>
              <SectionHeader
                title={scheme?.kind === 'grade-points' ? 'Semester SGPA' : 'Term Performance %'}
                subtitle="From your actual subject records"
              />
              <SystemCard>
                {chartData.length > 0 ? (
                  <BarChart
                    data={chartData}
                    color={theme.colors.primary}
                    maxValue={scoreMax}
                    formatValue={(v) => formatScore(v, scoreDecimals)}
                    accessibilityLabel={`Semester performance chart with ${chartData.length} terms`}
                  />
                ) : (
                  <EmptyState
                    icon={<AppIcon name="chart" size={24} color={theme.colors.primary} />}
                    title="No calculable results yet"
                    message="Complete a subject's marks in a semester and its score will appear here. Incomplete subjects are never counted as zero."
                  />
                )}
              </SystemCard>
            </View>
          </AnimatedSection>

          <AnimatedSection index={4}>
            <View style={styles.section}>
              <SectionHeader title="Subjects Overview" subtitle="Across all terms" />
              <SystemCard>
                <View style={styles.statGrid}>
                  <StatCell label="Total subjects" value={String(summary.totalSubjects)} />
                  <StatCell label="Completed" value={String(summary.subjectCounts.completed)} />
                  <StatCell label="Ongoing" value={String(summary.subjectCounts.ongoing)} />
                  <StatCell label="Not started" value={String(summary.subjectCounts['not-started'])} />
                </View>
                <Text style={styles.avgLine}>
                  {summary.averagePercentage !== null
                    ? `Average subject score: ${formatScore(summary.averagePercentage, scoreDecimals)}%`
                    : 'Average subject score appears once a subject has complete marks.'}
                  {summary.trend ? ` · Term trend: ${trendLabel(summary.trend)}` : ''}
                </Text>
              </SystemCard>
            </View>
          </AnimatedSection>
        </>
      )}

      <View style={styles.section}>
        <SectionHeader title="Module" subtitle="Terms, analytics, grading and history" />
        <View style={styles.stack}>
          <NavRow
            icon="chart"
            title="Semesters & terms"
            subtitle={`${terms.length} added`}
            onPress={() => router.push('/academics/terms')}
          />
          <NavRow
            icon="target"
            title="Analytics"
            subtitle="Trends, distribution, strongest subject"
            onPress={() => router.push('/academics/analytics')}
          />
          <NavRow
            icon="settings"
            title="Grading schemes"
            subtitle={scheme ? `Active: ${scheme.name}` : 'Configure bands, rounding and rules'}
            onPress={() => router.push('/academics/grading-schemes')}
          />
          <NavRow
            icon="clock"
            title="Academic history"
            subtitle={`${history.length} events recorded`}
            onPress={() => router.push('/academics/history')}
          />
          {profile ? (
            <NavRow
              icon="book"
              title="Education profile"
              subtitle="Edit institution, course and program details"
              onPress={() => router.push('/academics/profile')}
            />
          ) : null}
        </View>
      </View>

      {profile && history.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title="Recent Academic Activity"
            subtitle="Record changes — separate from your XP ledger"
            actionLabel="View all"
            onActionPress={() => router.push('/academics/history')}
          />
          <View style={styles.stack}>
            {history.slice(0, 5).map((event) => (
              <SystemCard key={event.id} style={styles.historyCard}>
                <Text style={styles.historyTitle}>{event.title}</Text>
                <Text style={styles.historyMeta}>
                  {event.description}
                </Text>
                <Text style={styles.historyTime}>{formatRelativeTime(event.createdAt)}</Text>
              </SystemCard>
            ))}
          </View>
        </View>
      ) : null}

      {!reduceMotion ? <View style={styles.bottomSpacer} /> : <View style={styles.bottomSpacer} />}
    </AppScreen>
  );
}

function educationLevelLabel(level: string): string {
  switch (level) {
    case 'school': return 'School';
    case 'diploma': return 'Diploma';
    case 'postgraduate': return 'Postgraduate';
    case 'other': return 'Other';
    default: return 'Undergraduate';
  }
}

function trendLabel(trend: string): string {
  if (trend === 'improving') return 'improving';
  if (trend === 'declining') return 'needs attention (improvement opportunity)';
  return 'stable';
}

function MetaItem({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <View style={metaStyles.item}>
      <Text style={[metaStyles.label, { color: theme.colors.textMuted }]}>{label.toUpperCase()}</Text>
      <Text style={[metaStyles.value, { color: theme.colors.textPrimary }]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function StatCell({ label, value, caption }: { label: string; value: string; caption?: string }) {
  const { theme } = useTheme();
  return (
    <View style={metaStyles.cell}>
      <Text style={[metaStyles.statValue, { color: theme.colors.textPrimary }]} numberOfLines={1}>{value}</Text>
      <Text style={[metaStyles.statLabel, { color: theme.colors.textSecondary }]}>{label}</Text>
      {caption ? <Text style={[metaStyles.statCaption, { color: theme.colors.textMuted }]}>{caption}</Text> : null}
    </View>
  );
}

function NavRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => [pressed && { opacity: 0.85 }]}
    >
      <SystemCard style={navStyles.card}>
        <View style={navStyles.row}>
          <View style={[navStyles.iconWrap, { backgroundColor: theme.colors.primarySoft }]}>
            <AppIcon name={icon} size={20} color={theme.colors.primary} />
          </View>
          <View style={navStyles.texts}>
            <Text style={[navStyles.title, { color: theme.colors.textPrimary }]}>{title}</Text>
            <Text style={[navStyles.subtitle, { color: theme.colors.textSecondary }]} numberOfLines={1}>
              {subtitle}
            </Text>
          </View>
          <AppIcon name="chevronRight" size={18} color={theme.colors.textMuted} />
        </View>
      </SystemCard>
    </Pressable>
  );
}

const metaStyles = StyleSheet.create({
  item: { flexBasis: '47%', flexGrow: 1 },
  label: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  value: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  cell: { flexBasis: '47%', flexGrow: 1 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 12, marginTop: 2 },
  statCaption: { fontSize: 11, marginTop: 2, lineHeight: 15 },
});
const navStyles = {
  card: { padding: 16 },
  row: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
  iconWrap: { width: 42, height: 42, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const },
  texts: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600' as const },
  subtitle: { fontSize: 12, marginTop: 2 },
};

function createStyles(theme: AppTheme) {
  return {
    iconWrap: {
      width: 40,
      height: 40,
      borderRadius: theme.radius.md,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
    },
    courseTitle: {
      ...theme.typography.title,
      fontSize: 20,
      color: theme.colors.textPrimary,
    },
    institution: {
      ...theme.typography.bodySmall,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.xs,
    },
    metaGrid: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: theme.spacing.lg,
      marginTop: theme.spacing.lg,
    },
    schemeCaption: {
      ...theme.typography.caption,
      color: theme.colors.textMuted,
      marginTop: theme.spacing.lg,
    },
    section: { marginTop: theme.spacing.xxl },
    stack: { gap: theme.spacing.md },
    pathRow: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'baseline' as const,
      marginBottom: theme.spacing.md,
      gap: theme.spacing.md,
    },
    pathLevel: { ...theme.typography.heading, color: theme.colors.textPrimary },
    pathXp: { ...theme.typography.caption, color: theme.colors.textSecondary, fontWeight: '600' as const },
    studyAction: { marginTop: theme.spacing.lg },
    disabledNote: {
      ...theme.typography.caption,
      color: theme.colors.textMuted,
      marginTop: theme.spacing.md,
    },
    statGrid: {
      flexDirection: 'row' as const,
      flexWrap: 'wrap' as const,
      gap: theme.spacing.xl,
    },
    noMarksNote: {
      ...theme.typography.bodySmall,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.lg,
    },
    avgLine: {
      ...theme.typography.bodySmall,
      color: theme.colors.textSecondary,
      marginTop: theme.spacing.lg,
    },
    emptyAction: { marginTop: theme.spacing.lg, minWidth: 220 },
    historyCard: { padding: theme.spacing.md },
    historyTitle: { ...theme.typography.label, fontSize: 14, color: theme.colors.textPrimary },
    historyMeta: { ...theme.typography.caption, color: theme.colors.textSecondary, marginTop: 2 },
    historyTime: { ...theme.typography.caption, color: theme.colors.textMuted, marginTop: 4 },
    bottomSpacer: { height: theme.spacing.xl },
  } as const;
}

import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useAcademicsStore } from '@/stores/academicsStore';
import { buildTermEntries, getAcademicsSummary, getActiveScheme, getEffectiveTermCalculation } from '@/services/academicSelectors';
import { computeCgpaProgression, getSubjectCalculation } from '@/services/academicGradingService';
import { formatNumber } from '@/utils/progress';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { BarChart } from '@/features/academics/components/BarChart';
import { InfoRow, LoadingOrEmpty, MutedText, StatCell, StatGrid } from '@/features/shared/components/ModuleUI';

export default function AnalyticsScreen() {
  const { theme } = useTheme();
  const profile = useAcademicsStore((s) => s.profile);
  const terms = useAcademicsStore((s) => s.terms);
  const subjects = useAcademicsStore((s) => s.subjects);
  const schemes = useAcademicsStore((s) => s.schemes);
  const activeSchemeId = useAcademicsStore((s) => s.activeSchemeId);
  const hasHydrated = useAcademicsStore((s) => s.hasHydrated);

  const state = useMemo(() => ({ profile, terms, subjects, schemes, activeSchemeId }), [profile, terms, subjects, schemes, activeSchemeId]);
  const scheme = getActiveScheme(state);
  const summary = useMemo(() => getAcademicsSummary(state), [state]);

  const termChart = useMemo(() => {
    if (!scheme) return [];
    return buildTermEntries(state).map((e) => {
      const c = getEffectiveTermCalculation(e.term, e.subjects, scheme);
      const v = c.sgpa ?? c.percentage;
      return v === null ? null : { label: e.term.name, value: v };
    }).filter((p): p is { label: string; value: number } => p !== null);
  }, [state, scheme]);

  const cgpaPoints = useMemo(() => (scheme ? computeCgpaProgression(buildTermEntries(state), scheme) : []), [state, scheme]);

  const gradeDistribution = useMemo(() => {
    if (!scheme) return [];
    const map = new Map<string, number>();
    for (const s of subjects) {
      const c = getSubjectCalculation(s, scheme);
      if (c.grade) map.set(c.grade, (map.get(c.grade) ?? 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count }));
  }, [subjects, scheme]);

  const subjectBars = useMemo(() => {
    if (!scheme) return [];
    return subjects.map((s) => {
      const c = getSubjectCalculation(s, scheme);
      return c.percentage === null ? null : { label: s.name, value: c.percentage };
    }).filter((p): p is { label: string; value: number } => p !== null).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [subjects, scheme]);

  const hasAny = subjects.length > 0 || terms.length > 0;
  const creditProgress = summary.requiredCreditsTotal && summary.requiredCreditsTotal > 0
    ? summary.creditsEarned / summary.requiredCreditsTotal
    : null;

  return (
    <AppScreen scroll>
      <AppHeader title="Academic Analytics" subtitle="Computed only from records you entered — no predictions" showBack />
      {!hasAny ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="chart" title="No academic data yet" message="Add terms, subjects and marks, and analytics will be calculated from those real records. Nothing is estimated here.">
          <View style={styles.action}><PrimaryButton title="Add first term" onPress={() => router.push('/academics/term-edit')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SystemCard>
            <StatGrid>
              <StatCell label={scheme?.kind === 'grade-points' ? 'CGPA (credit-weighted)' : 'Cumulative %'} value={summary.cgpa ? (summary.cgpa.cgpa ?? summary.cgpa.percentage ?? 0).toString() : '—'} caption={summary.cgpa?.convertedPercentage != null ? `≈ ${summary.cgpa.convertedPercentage}% with your scheme's conversion` : 'Never a plain average of term scores'} />
              <StatCell label={summary.currentTermScoreLabel} value={summary.currentTermScore?.toString() ?? '—'} caption={summary.currentTerm?.name ?? 'No current term'} />
              <StatCell label="Trend (term to term)" value={summary.trend ?? '—'} />
              <StatCell label="Average subject %" value={summary.averagePercentage !== null ? summary.averagePercentage.toFixed(2) : '—'} />
            </StatGrid>
          </SystemCard>

          <View style={styles.section}>
            <SectionHeader title="Semester performance" subtitle={scheme?.kind === 'grade-points' ? 'SGPA per term (finalized snapshots preserved)' : 'Term percentage'} />
            <SystemCard>
              {termChart.length ? (
                <BarChart data={termChart} color={theme.colors.primary} maxValue={scheme?.kind === 'grade-points' ? 10 : 100} accessibilityLabel="Semester performance chart" />
              ) : <MutedText>No calculable term yet — complete a subject's marks first.</MutedText>}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="CGPA progression" subtitle="Cumulative credit-weighted value after each term" />
            <SystemCard>
              {cgpaPoints.length ? (
                <BarChart data={cgpaPoints.map((p) => ({ label: p.label, value: p.value }))} color={theme.colors.accentCyan} maxValue={scheme?.kind === 'grade-points' ? 10 : 100} accessibilityLabel="CGPA progression chart" />
              ) : <MutedText>CGPA appears once at least one credit-bearing subject has complete marks.</MutedText>}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Subject performance" subtitle="Highest and lowest are observations of your records, not labels" />
            <SystemCard>
              {summary.strongestSubject ? <InfoRow label="Highest subject" value={`${summary.strongestSubject.subject.name} — ${summary.strongestSubject.percentage}%`} /> : null}
              {summary.weakestSubject ? <InfoRow label="Opportunity to improve" value={`${summary.weakestSubject.subject.name} — ${summary.weakestSubject.percentage}% (lowest complete subject)`} /> : null}
              {subjectBars.length ? (
                <View style={styles.chartGap}>
                  <BarChart data={subjectBars} color={theme.colors.primary} maxValue={100} accessibilityLabel="Subject percentage chart" />
                </View>
              ) : <MutedText>No complete subjects yet.</MutedText>}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Grade distribution" />
            <SystemCard>
              {gradeDistribution.length ? gradeDistribution.map((g) => (
                <InfoRow key={g.label} label={`Grade ${g.label}`} value={`${g.count} subject${g.count === 1 ? '' : 's'}`} />
              )) : <MutedText>No grades calculated yet.</MutedText>}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Credit completion" />
            <SystemCard>
              <InfoRow label="Credits earned" value={formatNumber(summary.creditsEarned)} />
              <InfoRow label="Credits attempted" value={formatNumber(summary.creditsAttempted)} />
              {summary.requiredCreditsTotal !== null ? <InfoRow label="Required total" value={formatNumber(summary.requiredCreditsTotal)} /> : null}
              {summary.creditsRemaining !== null ? <InfoRow label="Remaining" value={formatNumber(summary.creditsRemaining)} /> : null}
              {creditProgress !== null ? (
                <View>
                  <ProgressBar progress={creditProgress} accessibilityLabel="Credit completion progress" />
                  <MutedText>{`${Math.round(Math.min(creditProgress, 1) * 100)}% of required credits earned`}</MutedText>
                </View>
              ) : <MutedText>Set total required credits in your education profile to see completion progress.</MutedText>}
              <InfoRow label="Terms completed" value={`${summary.completedTerms} of ${summary.totalTerms} added${summary.remainingTerms !== null ? ` · ${summary.remainingTerms} remaining in program` : ''}`} />
            </SystemCard>
          </View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 24 },
  action: { marginTop: 16, minWidth: 200 },
  chartGap: { marginTop: 16 },
});

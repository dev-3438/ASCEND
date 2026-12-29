import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { fmtPct, getGateSummary, mockPercentage, calcAccuracy } from '@/services/gateService';
import { toDateKey } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { BarChart } from '@/features/academics/components/BarChart';
import { InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';

export default function GateAnalyticsScreen() {
  const { theme } = useTheme();
  const profile = useGateStore((s) => s.profile);
  const subjects = useGateStore((s) => s.subjects);
  const topics = useGateStore((s) => s.topics);
  const lectures = useGateStore((s) => s.lectures);
  const dppSessions = useGateStore((s) => s.dppSessions);
  const pyqSessions = useGateStore((s) => s.pyqSessions);
  const mocks = useGateStore((s) => s.mocks);
  const revisions = useGateStore((s) => s.revisions);
  const hasHydrated = useGateStore((s) => s.hasHydrated);

  const summary = useMemo(() => getGateSummary({
    subjects, topics, lectures, dpp: dppSessions, pyq: pyqSessions, mocks, revisions,
    rule: profile?.syllabusRule ?? 'assessed-only', todayKey: toDateKey(new Date()),
  }), [subjects, topics, lectures, dppSessions, pyqSessions, mocks, revisions, profile]);

  const hasAny = subjects.length > 0 || topics.length > 0 || lectures.length > 0 || dppSessions.length > 0 || pyqSessions.length > 0 || mocks.length > 0;
  const subjectName = (id: string) => subjects.find((s) => s.id === id)?.name ?? 'Subject';
  const topicName = (id: string | null) => (id ? topics.find((t) => t.id === id)?.name ?? 'Topic' : 'General');

  return (
    <AppScreen scroll>
      <AppHeader title="GATE Analytics" subtitle="Syllabus, practice and mock records — nothing predicted" showBack />
      {!hasAny ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="chart" title="No GATE data yet" message="Add subjects, topics, lectures, practice or mocks and analytics will use those records.">
          <View style={styles.action}><PrimaryButton title="Set up profile" onPress={() => router.push('/gate/profile')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SectionHeader title="Overall syllabus" subtitle={`Rule: ${profile?.syllabusRule === 'staged-credit' ? 'staged credit' : 'assessed-only'}`} />
          <SystemCard>
            <InfoRow label="Completion" value={fmtPct(summary.syllabusPercent)} />
            <ProgressBar progress={summary.syllabusPercent / 100} color={theme.pathColors.gate.main} accessibilityLabel="Syllabus completion" />
            <InfoRow label="Not started / Learning" value={`${summary.topicsByStatus['not-started']} / ${summary.topicsByStatus.learning}`} />
            <InfoRow label="Practiced / Revised" value={`${summary.topicsByStatus.practiced} / ${summary.topicsByStatus.revised}`} />
            <InfoRow label="Assessed" value={summary.topicsByStatus.assessed.toString()} />
          </SystemCard>

          <View style={styles.section}>
            <SectionHeader title="Subject-wise progress" />
            <SystemCard>
              {summary.subjectProgress.length ? summary.subjectProgress.map((sp) => (
                <View key={sp.subject.id} style={styles.rowSpacer}>
                  <InfoRow label={`${sp.subject.name} (${sp.topicCount} topics)`} value={fmtPct(sp.percent)} />
                  <ProgressBar progress={sp.percent / 100} color={theme.pathColors.gate.main} accessibilityLabel={`${sp.subject.name} progress`} />
                </View>
              )) : <MutedText>No subjects yet.</MutedText>}
            </SystemCard>
          </View>

          {summary.subjectProgress.length ? (
            <View style={styles.section}>
              <SectionHeader title="Subject chart" />
              <SystemCard>
                <BarChart data={summary.subjectProgress.map((sp) => ({ label: sp.subject.name, value: Math.round(sp.percent) }))} color={theme.pathColors.gate.main} maxValue={100} accessibilityLabel="Subject progress chart" formatValue={(v) => `${v}%`} />
              </SystemCard>
            </View>
          ) : null}

          <View style={styles.section}>
            <SectionHeader title="Study activity" />
            <SystemCard>
              <InfoRow label="Total study time" value={`${Math.round(summary.totalStudyMinutes / 60 * 10) / 10} hours`} />
              <InfoRow label="Lectures completed / planned" value={`${summary.lecturesCompleted} / ${summary.lecturesPlanned}`} />
              <InfoRow label="DPP sessions" value={`${summary.dppSessions} · accuracy ${fmtPct(summary.dppAccuracy)} (${summary.dppCorrect}/${summary.dppAttempted})`} />
              <InfoRow label="PYQ sessions" value={`${summary.pyqSessions} · accuracy ${fmtPct(summary.pyqAccuracy)} (${summary.pyqCorrect}/${summary.pyqAttempted})`} />
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="PYQ by year" />
            <SystemCard>
              {summary.pyqByYear.length ? summary.pyqByYear.map((y) => <InfoRow key={y.label} label={y.label} value={`${y.count} attempted`} />) : <MutedText>No PYQ sessions recorded.</MutedText>}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Recent practice detail" />
            <SystemCard>
              {[...dppSessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((d) => (
                <InfoRow key={d.id} label={`DPP ${d.date} · ${subjectName(d.subjectId)}`} value={`${d.correct}/${d.attempted} (${fmtPct(calcAccuracy(d.correct, d.attempted))})`} />
              ))}
              {[...pyqSessions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((p) => (
                <InfoRow key={p.id} label={`PYQ ${p.year} · ${subjectName(p.subjectId)} · ${topicName(p.topicId)}`} value={`${p.correct}/${p.attempted} (${fmtPct(calcAccuracy(p.correct, p.attempted))})`} />
              ))}
              {!dppSessions.length && !pyqSessions.length ? <MutedText>No DPP or PYQ sessions yet.</MutedText> : null}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Mock-test history" subtitle="Recorded scores only — never a prediction of your result" />
            <SystemCard>
              <InfoRow label="Mocks recorded" value={summary.mocks.toString()} />
              <InfoRow label="Average marks %" value={fmtPct(summary.mockAveragePercent)} />
              <InfoRow label="Average accuracy" value={fmtPct(summary.mockAverageAccuracy)} />
              <InfoRow label="Highest recorded %" value={fmtPct(summary.bestMockPercent)} />
              {summary.recentMocks.map((m) => (
                <InfoRow key={m.id} label={`${m.name} (${m.date})`} value={`${m.marksObtained}/${m.totalMarks} (${fmtPct(mockPercentage(m))})`} />
              ))}
              {!mocks.length ? <MutedText>No mocks recorded.</MutedText> : null}
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Revision coverage" />
            <SystemCard>
              <InfoRow label="Topics revised at least once" value={`${summary.revisedTopicCount} / ${summary.totalTopics} (${fmtPct(summary.revisionCoveragePercent, 0)})`} />
              <InfoRow label="Total revision sessions" value={summary.revisions.toString()} />
              {summary.notRecentlyRevised.slice(0, 6).map((t) => <InfoRow key={t.id} label={`Stale: ${t.name}`} value={t.status} />)}
            </SystemCard>
          </View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  section: { marginTop: 24 }, rowSpacer: { marginBottom: 12 }, action: { marginTop: 16, minWidth: 200 },
});

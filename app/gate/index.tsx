import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { fmtPct, getGateSummary } from '@/services/gateService';
import { toDateKey } from '@/utils/dates';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { InfoRow, LoadingOrEmpty, MutedText, NavRow, PathXPInfo, StatCell, StatGrid } from '@/features/shared/components/ModuleUI';

export default function GateDashboardScreen() {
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

  const hasAny = Boolean(profile) || subjects.length > 0 || topics.length > 0;
  const studyHours = Math.round((summary.totalStudyMinutes / 60) * 10) / 10;

  return (
    <AppScreen scroll>
      <AppHeader title="GATE" subtitle={profile ? `Paper ${profile.paper}${profile.examYear ? ` · ${profile.examYear}` : ''}` : 'Graduate Aptitude Test preparation'} showBack />
      <PathXPInfo pathId="gate" />
      {!hasAny ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="gate" title="Your GATE preparation journey hasn't started" message="Configure your exam paper and year, then add subjects and topics. Nothing is pre-filled as progress.">
          <View style={styles.action}><PrimaryButton title="Set up GATE profile" onPress={() => router.push('/gate/profile')} /></View>
        </LoadingOrEmpty>
      ) : (
        <>
          <View style={styles.section}>
            <SectionHeader title="Syllabus completion" subtitle={`Rule: ${profile?.syllabusRule === 'staged-credit' ? 'staged credit (Learning counts partially)' : 'assessed-only'} — Learning alone is never fully complete`} />
            <SystemCard>
              <ProgressBar progress={summary.syllabusPercent / 100} color={theme.pathColors.gate.main} accessibilityLabel="Overall syllabus completion" />
              <View style={styles.spacer} />
              <StatGrid>
                <StatCell label="Syllabus complete" value={fmtPct(summary.syllabusPercent)} caption={`${summary.assessedTopics} assessed of ${summary.totalTopics} topics`} />
                <StatCell label="Study hours" value={String(studyHours)} caption="Completed lectures + topic actual + revisions" />
                <StatCell label="Lectures" value={`${summary.lecturesCompleted} done`} caption={`${summary.lecturesPlanned} planned`} />
                <StatCell label="DPP accuracy" value={fmtPct(summary.dppAccuracy)} caption={`${summary.dppCorrect}/${summary.dppAttempted} correct`} />
                <StatCell label="PYQs" value={`${summary.pyqSessions} sessions`} caption={`Accuracy ${fmtPct(summary.pyqAccuracy)}`} />
                <StatCell label="Mocks" value={String(summary.mocks)} caption={summary.mockAveragePercent !== null ? `Avg ${fmtPct(summary.mockAveragePercent)} of total marks` : 'No mock average yet'} />
              </StatGrid>
            </SystemCard>
          </View>

          <View style={styles.section}>
            <SectionHeader title="Subject progress" actionLabel="All subjects" onActionPress={() => router.push('/gate/subjects')} />
            <SystemCard>
              {summary.subjectProgress.length ? summary.subjectProgress.slice(0, 6).map((sp) => (
                <View key={sp.subject.id}>
                  <InfoRow label={`${sp.subject.name} (${sp.topicCount} topics)`} value={fmtPct(sp.percent)} />
                  <ProgressBar progress={sp.percent / 100} color={theme.pathColors.gate.main} accessibilityLabel={`${sp.subject.name} progress`} />
                </View>
              )) : <MutedText>No subjects yet. Add a subject or import the starter catalogue for your paper.</MutedText>}
            </SystemCard>
          </View>

          {summary.notRecentlyRevised.length ? (
            <View style={styles.section}>
              <SectionHeader title="Not revised recently" subtitle="Started topics with no revision in 30+ days (informational only)" />
              <SystemCard>
                {summary.notRecentlyRevised.slice(0, 5).map((t) => (
                  <InfoRow key={t.id} label={t.name} value={t.status} />
                ))}
              </SystemCard>
            </View>
          ) : null}
        </>
      )}

      <View style={styles.section}>
        <SectionHeader title="Module" subtitle="Profile, syllabus trackers and analytics" />
        <View style={styles.stack}>
          <NavRow icon="settings" title="GATE profile" subtitle={profile ? `Paper ${profile.paper}${profile.examYear ? ` · ${profile.examYear}` : ''}` : 'Exam year, paper, goals'} onPress={() => router.push('/gate/profile')} />
          <NavRow icon="book" title="Subjects & topics" subtitle={`${summary.totalSubjects} subjects · ${summary.totalTopics} topics`} onPress={() => router.push('/gate/subjects')} />
          <NavRow icon="clock" title="Lectures" subtitle={`${summary.lecturesCompleted} completed`} onPress={() => router.push('/gate/lectures')} />
          <NavRow icon="target" title="DPP practice" subtitle={`${summary.dppSessions} sessions · accuracy ${fmtPct(summary.dppAccuracy)}`} onPress={() => router.push('/gate/dpp')} />
          <NavRow icon="zap" title="PYQs" subtitle={`${summary.pyqSessions} sessions · accuracy ${fmtPct(summary.pyqAccuracy)}`} onPress={() => router.push('/gate/pyq')} />
          <NavRow icon="trophy" title="Mock tests" subtitle={`${summary.mocks} recorded — scores never predict GATE results`} onPress={() => router.push('/gate/mocks')} />
          <NavRow icon="check" title="Revisions" subtitle={`${summary.revisions} revisions · coverage ${fmtPct(summary.revisionCoveragePercent, 0)}`} onPress={() => router.push('/gate/revisions')} />
          <NavRow icon="chart" title="Analytics" subtitle="Subject, DPP, PYQ, mock and revision coverage" onPress={() => router.push('/gate/analytics')} />
        </View>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  section: { marginTop: 24 },
  stack: { gap: 12 },
  action: { marginTop: 16, minWidth: 220 },
  spacer: { height: 12 },
});

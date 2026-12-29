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
import { CardTitle, InfoRow, LoadingOrEmpty, MutedText } from '@/features/shared/components/ModuleUI';
import { Pressable } from 'react-native';

export default function GateSubjectsScreen() {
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

  return (
    <AppScreen scroll>
      <AppHeader title="GATE Subjects" subtitle="Catalogue is configurable — custom subjects and papers welcome" showBack />
      {subjects.length === 0 ? (
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="No subjects yet" message="Add a subject manually, or import the starter catalogue for your paper from the GATE profile.">
          <View style={styles.action}>
            <PrimaryButton title="Add a subject" onPress={() => router.push('/gate/subject-edit')} />
          </View>
        </LoadingOrEmpty>
      ) : (
        <>
          <SectionHeader title={`${subjects.length} subjects`} />
          <View style={styles.stack}>
            {summary.subjectProgress.map((sp) => (
              <Pressable key={sp.subject.id} onPress={() => router.push(`/gate/subject?id=${sp.subject.id}`)} accessibilityRole="button" accessibilityLabel={`${sp.subject.name}, ${fmtPct(sp.percent)} complete`}>
                <SystemCard>
                  <CardTitle>{sp.subject.name}</CardTitle>
                  <MutedText>{`${sp.subject.paper}${sp.subject.code ? ` · ${sp.subject.code}` : ''} · ${sp.topicCount} topics · ${fmtPct(sp.percent)}`}</MutedText>
                  <ProgressBar progress={sp.percent / 100} color={theme.pathColors.gate.main} accessibilityLabel={`${sp.subject.name} progress`} />
                </SystemCard>
              </Pressable>
            ))}
          </View>
          <View style={styles.action}>
            <PrimaryButton title="Add subject" onPress={() => router.push('/gate/subject-edit')} />
          </View>
        </>
      )}
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ stack: { gap: 12 }, action: { marginTop: 16 } });

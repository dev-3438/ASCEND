import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { fmtPct, subjectProgressPercent } from '@/services/gateService';
import type { GatePriority, GateTopicStatus } from '@/types/gate';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { CardTitle, ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }
const STATUSES: readonly { value: GateTopicStatus; label: string }[] = [
  { value: 'not-started', label: 'Not started' }, { value: 'learning', label: 'Learning' },
  { value: 'practiced', label: 'Practiced' }, { value: 'revised', label: 'Revised' }, { value: 'assessed', label: 'Assessed' },
];
const PRIORITIES: readonly { value: GatePriority; label: string }[] = [
  { value: 'high', label: 'High' }, { value: 'medium', label: 'Medium' }, { value: 'low', label: 'Low' },
];

export default function GateSubjectDetailScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const subjects = useGateStore((s) => s.subjects);
  const topics = useGateStore((s) => s.topics);
  const profile = useGateStore((s) => s.profile);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createTopic = useGateStore((s) => s.createTopic);
  const deleteSubject = useGateStore((s) => s.deleteSubject);

  const subject = id ? subjects.find((s) => s.id === id) : undefined;
  const ownTopics = useMemo(() => (subject ? topics.filter((t) => t.subjectId === subject.id) : []), [topics, subject]);
  const percent = subjectProgressPercent(ownTopics, profile?.syllabusRule ?? 'assessed-only');

  const [topicName, setTopicName] = useState('');
  const [priority, setPriority] = useState<GatePriority>('medium');
  const [status, setStatus] = useState<GateTopicStatus>('not-started');
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);

  if (!subject) {
    return (
      <AppScreen scroll>
        <AppHeader title="Subject" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="Subject not found" message="This subject may have been deleted. Deletions are kept in GATE history.">
          <View style={styles.action}><PrimaryButton title="View subjects" onPress={() => router.replace('/gate/subjects')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const onAddTopic = () => {
    setNote(null);
    const r = createTopic({ subjectId: subject.id, name: topicName, description: '', priority, status, estimatedHours: '', actualHours: '', notes: '', completionDate: '' });
    setErrors(Object.values(r.errors).filter(Boolean) as string[]);
    if (r.ok) { setNote('Topic added.'); setTopicName(''); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={subject.name} subtitle={`${subject.paper} · ${fmtPct(percent)} complete`} showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      <SystemCard>
        <InfoRow label="Paper" value={subject.paper} />
        <InfoRow label="Code" value={subject.code || '—'} />
        <InfoRow label="Topics" value={ownTopics.length.toString()} />
        <ProgressBar progress={percent / 100} color={theme.pathColors.gate.main} accessibilityLabel="Subject completion" />
        {subject.description ? <MutedText>{subject.description}</MutedText> : null}
      </SystemCard>

      <View style={styles.section}>
        <SectionHeader title={`Topics (${ownTopics.length})`} subtitle="Tap a topic for detail, status and revisions" />
        {ownTopics.length === 0 ? <MutedText>No topics yet — add your first topic below.</MutedText> : (
          <View style={styles.stack}>
            {ownTopics.map((t) => (
              <Pressable key={t.id} onPress={() => router.push(`/gate/topic?id=${t.id}`)} accessibilityRole="button" accessibilityLabel={`${t.name}, ${t.status}`}>
                <SystemCard>
                  <CardTitle>{t.name}</CardTitle>
                  <MutedText>{`Priority ${t.priority} · ${t.status} · est ${t.estimatedHours}h · actual ${t.actualHours}h`}</MutedText>
                </SystemCard>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>Add topic</FieldLabel>
          <FormField label="Topic name *" value={topicName} onChangeText={setTopicName} placeholder="e.g. Deadlock" />
          <FieldLabel>Priority</FieldLabel>
          <OptionChips options={PRIORITIES} value={priority} onChange={setPriority} accessibilityLabel="Priority" />
          <FieldLabel>Status</FieldLabel>
          <OptionChips options={STATUSES} value={status} onChange={setStatus} accessibilityLabel="Topic status" />
          <MutedText>Moving a topic to Learning (or beyond) the first time earns the one-time topic-learning XP. Toggling back and forth never re-awards it.</MutedText>
          <View style={styles.actions}><PrimaryButton title="Add topic" onPress={onAddTopic} /></View>
        </SystemCard>
      </View>

      <View style={styles.section}>
        <View style={styles.stack}>
          <SecondaryButton title="Edit subject" onPress={() => router.push(`/gate/subject-edit?id=${subject.id}`)} />
        </View>
      </View>
      <ConfirmDeleteButton label={`Delete ${subject.name} and all its topics`} onConfirm={() => { deleteSubject(subject.id); router.replace('/gate/subjects'); }} />
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 }, action: { marginTop: 16, minWidth: 200 },
});

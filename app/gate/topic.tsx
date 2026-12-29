import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTheme } from '@/theme/useTheme';
import { useGateStore } from '@/stores/gateStore';
import { toDateKey } from '@/utils/dates';
import type { GateTopicStatus } from '@/types/gate';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { SystemCard } from '@/components/ui/SystemCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SecondaryButton } from '@/components/ui/SecondaryButton';
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

function paramId(raw: string | string[] | undefined): string | undefined { return (Array.isArray(raw) ? raw[0] : raw) || undefined; }
const STATUSES: readonly { value: GateTopicStatus; label: string }[] = [
  { value: 'not-started', label: 'Not started' }, { value: 'learning', label: 'Learning' },
  { value: 'practiced', label: 'Practiced' }, { value: 'revised', label: 'Revised' }, { value: 'assessed', label: 'Assessed' },
];

export default function GateTopicDetailScreen() {
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = paramId(params.id);
  const topics = useGateStore((s) => s.topics);
  const subjects = useGateStore((s) => s.subjects);
  const lectures = useGateStore((s) => s.lectures);
  const dppSessions = useGateStore((s) => s.dppSessions);
  const pyqSessions = useGateStore((s) => s.pyqSessions);
  const revisions = useGateStore((s) => s.revisions);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const setTopicStatus = useGateStore((s) => s.setTopicStatus);
  const deleteTopic = useGateStore((s) => s.deleteTopic);
  const createRevision = useGateStore((s) => s.createRevision);
  const deleteRevision = useGateStore((s) => s.deleteRevision);

  const topic = id ? topics.find((t) => t.id === id) : undefined;
  const [note, setNote] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [revDate, setRevDate] = useState(toDateKey(new Date()));
  const [revMinutes, setRevMinutes] = useState('');
  const [revConfidence, setRevConfidence] = useState('');
  const [revNotes, setRevNotes] = useState('');

  if (!topic) {
    return (
      <AppScreen scroll>
        <AppHeader title="Topic" subtitle="Not found" showBack />
        <LoadingOrEmpty hydrated={hasHydrated} icon="book" title="Topic not found" message="This topic may have been deleted.">
          <View style={styles.action}><PrimaryButton title="View subjects" onPress={() => router.replace('/gate/subjects')} /></View>
        </LoadingOrEmpty>
      </AppScreen>
    );
  }

  const subject = subjects.find((s) => s.id === topic.subjectId);
  const ownRevisions = revisions.filter((r) => r.topicId === topic.id).sort((a, b) => b.date.localeCompare(a.date));
  const ownLectures = lectures.filter((l) => l.topicId === topic.id);
  const ownDpp = dppSessions.filter((d) => d.topicId === topic.id);
  const ownPyq = pyqSessions.filter((p) => p.topicId === topic.id);

  const onStatus = (s: GateTopicStatus) => {
    setTopicStatus(topic.id, s);
    setNote(`Status → ${s}. First move to Learning or beyond earns the one-time topic XP; toggling never re-awards it.`);
  };
  const onRevision = () => {
    setNote(null);
    const r = createRevision({ topicId: topic.id, date: revDate, durationMinutes: revMinutes, confidence: revConfidence, notes: revNotes });
    setErrors(Object.values(r.errors).filter(Boolean) as string[]);
    if (r.ok) { setNote('Revision recorded (+10 XP once per revision record).'); setRevMinutes(''); setRevConfidence(''); setRevNotes(''); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title={topic.name} subtitle={`${subject?.name ?? 'Subject'} · ${topic.status}`} showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      <SystemCard>
        <InfoRow label="Status" value={topic.status} />
        <InfoRow label="Priority" value={topic.priority} />
        <InfoRow label="Estimated / actual hours" value={`${topic.estimatedHours} / ${topic.actualHours}`} />
        <InfoRow label="Completion date" value={topic.completionDate ?? '—'} />
        {topic.description ? <MutedText>{topic.description}</MutedText> : null}
        {topic.notes ? <MutedText>{topic.notes}</MutedText> : null}
      </SystemCard>

      <View style={styles.section}>
        <SectionHeader title="Change status" subtitle="Statuses move learning forward — viewing never awards XP" />
        <OptionChips options={STATUSES} value={topic.status} onChange={onStatus} accessibilityLabel="Set topic status" />
        <View style={styles.actions}><SecondaryButton title="Edit topic details" onPress={() => router.push(`/gate/topic-edit?id=${topic.id}`)} /></View>
      </View>

      <View style={styles.section}>
        <SectionHeader title={`Revisions (${ownRevisions.length})`} subtitle="Revision number is assigned automatically" />
        <View style={styles.stack}>
          {ownRevisions.map((r) => (
            <SystemCard key={r.id}>
              <InfoRow label={`Revision #${r.revisionNumber}`} value={`${r.date} · ${r.durationMinutes} min`} />
              <MutedText>{r.confidence !== null ? `Confidence ${r.confidence}/5` : 'Confidence not rated'}{r.notes ? ` · ${r.notes}` : ''}</MutedText>
              <ConfirmDeleteButton label="Delete revision" onConfirm={() => deleteRevision(r.id)} />
            </SystemCard>
          ))}
        </View>
        <SystemCard style={styles.addCard}>
          <FieldLabel>Record revision</FieldLabel>
          <FormField label="Date (YYYY-MM-DD) *" value={revDate} onChangeText={setRevDate} />
          <FormField label="Time spent (minutes) *" value={revMinutes} onChangeText={setRevMinutes} keyboardType="numeric" />
          <FormField label="Confidence 1–5 (optional)" value={revConfidence} onChangeText={setRevConfidence} keyboardType="numeric" />
          <FormField label="Notes" value={revNotes} onChangeText={setRevNotes} multiline />
          <View style={styles.actions}><PrimaryButton title="Record revision · +10 XP" onPress={onRevision} /></View>
        </SystemCard>
      </View>

      <View style={styles.section}>
        <SectionHeader title="Linked activity" />
        <SystemCard>
          <InfoRow label="Lectures" value={ownLectures.length.toString()} />
          <InfoRow label="DPP sessions" value={ownDpp.length.toString()} />
          <InfoRow label="PYQ sessions" value={ownPyq.length.toString()} />
          <MutedText>Manage lectures, DPP and PYQs from their tracker screens (subject stays linked if this topic is deleted).</MutedText>
        </SystemCard>
      </View>

      <ConfirmDeleteButton label={`Delete ${topic.name}`} onConfirm={() => { deleteTopic(topic.id); router.replace(`/gate/subject?id=${topic.subjectId}`); }} />
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({
  section: { marginTop: 24 }, stack: { gap: 12 }, addCard: { marginTop: 12 }, actions: { marginTop: 12 }, action: { marginTop: 16, minWidth: 200 },
});

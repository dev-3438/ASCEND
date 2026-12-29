import { useState } from 'react';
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
import { FormField } from '@/features/academics/components/FormField';
import { OptionChips } from '@/features/academics/components/OptionChips';
import { ConfirmDeleteButton, ErrorList, FieldLabel, InfoRow, LoadingOrEmpty, MutedText, SuccessNote } from '@/features/shared/components/ModuleUI';

export default function GateRevisionsScreen() {
  const { theme } = useTheme();
  const revisions = useGateStore((s) => s.revisions);
  const topics = useGateStore((s) => s.topics);
  const subjects = useGateStore((s) => s.subjects);
  const profile = useGateStore((s) => s.profile);
  const lectures = useGateStore((s) => s.lectures);
  const dppSessions = useGateStore((s) => s.dppSessions);
  const pyqSessions = useGateStore((s) => s.pyqSessions);
  const mocks = useGateStore((s) => s.mocks);
  const hasHydrated = useGateStore((s) => s.hasHydrated);
  const createRevision = useGateStore((s) => s.createRevision);
  const deleteRevision = useGateStore((s) => s.deleteRevision);

  const [topicId, setTopicId] = useState('');
  const [date, setDate] = useState(toDateKey(new Date()));
  const [durationMinutes, setDurationMinutes] = useState('');
  const [confidence, setConfidence] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);

  const summary = getGateSummary({ subjects, topics, lectures, dpp: dppSessions, pyq: pyqSessions, mocks, revisions, rule: profile?.syllabusRule ?? 'assessed-only', todayKey: toDateKey(new Date()) });
  const topicName = (id: string) => topics.find((t) => t.id === id)?.name ?? 'Topic (deleted)';

  const onSave = () => {
    setNote(null);
    const r = createRevision({ topicId, date, durationMinutes, confidence, notes });
    setErrors(Object.values(r.errors).filter(Boolean) as string[]);
    if (r.ok) { setNote('Revision recorded (+10 XP once per record).'); setDurationMinutes(''); setConfidence(''); setNotes(''); }
  };

  return (
    <AppScreen scroll>
      <AppHeader title="Revisions" subtitle="Coverage only — no unsupported mastery claims" showBack />
      <SuccessNote text={note} />
      <ErrorList errors={errors} />
      <SystemCard>
        <InfoRow label="Revision coverage" value={`${fmtPct(summary.revisionCoveragePercent, 0)} of topics revised at least once`} />
        <InfoRow label="Total revisions" value={summary.revisions.toString()} />
      </SystemCard>

      {summary.notRecentlyRevised.length ? (
        <View style={styles.section}>
          <SectionHeader title="Not revised recently" subtitle="Started topics with no revision in the last 30 days" />
          <SystemCard>
            {summary.notRecentlyRevised.slice(0, 8).map((t) => <InfoRow key={t.id} label={t.name} value={t.status} />)}
          </SystemCard>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="All revisions" />
        {revisions.length === 0 ? (
          <LoadingOrEmpty hydrated={hasHydrated} icon="check" title="No revisions recorded" message="Record a revision against a topic — revision numbers are assigned automatically." />
        ) : (
          <View style={styles.stack}>
            {[...revisions].sort((a, b) => b.date.localeCompare(a.date)).map((r) => (
              <SystemCard key={r.id}>
                <InfoRow label={`${topicName(r.topicId)} — #${r.revisionNumber}`} value={`${r.date} · ${r.durationMinutes} min`} />
                <MutedText>{r.confidence !== null ? `Confidence ${r.confidence}/5` : 'Confidence not rated'}{r.notes ? ` · ${r.notes}` : ''}</MutedText>
                <ConfirmDeleteButton label="Delete revision" onConfirm={() => deleteRevision(r.id)} />
              </SystemCard>
            ))}
          </View>
        )}
      </View>

      <View style={styles.section}>
        <SystemCard>
          <FieldLabel>Record revision</FieldLabel>
          {topics.length ? <OptionChips options={topics.map((t) => ({ value: t.id, label: t.name }))} value={topicId} onChange={setTopicId} accessibilityLabel="Revision topic" /> : <MutedText>Add a topic first (Subjects → subject → topic).</MutedText>}
          <FormField label="Date (YYYY-MM-DD) *" value={date} onChangeText={setDate} />
          <FormField label="Time spent (minutes) *" value={durationMinutes} onChangeText={setDurationMinutes} keyboardType="numeric" />
          <FormField label="Confidence 1–5 (optional)" value={confidence} onChangeText={setConfidence} keyboardType="numeric" />
          <FormField label="Notes" value={notes} onChangeText={setNotes} multiline />
          <View style={styles.actions}><PrimaryButton title="Record revision · +10 XP" onPress={onSave} /></View>
          <View style={styles.actions}><PrimaryButton title="Browse subjects & topics" onPress={() => router.push('/gate/subjects')} /></View>
        </SystemCard>
      </View>
      <View style={{ height: theme.spacing.xxl }} />
    </AppScreen>
  );
}
const styles = StyleSheet.create({ section: { marginTop: 24 }, stack: { gap: 12 }, actions: { marginTop: 12 } });

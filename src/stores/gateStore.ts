import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  GATE_XP_REWARDS, dppActivityId, lectureCompletedActivityId, mockActivityId,
  pyqActivityId, revisionActivityId, topicLearningActivityId,
} from '@/constants/gate';
import type {
  GateDppInput, GateDppSession, GateHistoryEvent, GateHistoryEventType, GateLecture, GateLectureInput,
  GateMockInput, GateMockTest, GateProfile, GateProfileInput, GatePyqInput, GatePyqSession,
  GateRevision, GateRevisionInput, GateSubject, GateSubjectInput, GateTopic, GateTopicInput,
} from '@/types/gate';
import { useProgressionStore } from '@/stores/progressionStore';
import { deserializeGateSnapshot, serializeGateSnapshot, GATE_STORAGE_KEY, type GateLedgerState } from '@/services/gatePersistence';
import {
  catalogForPaper, parseOptionalNumber, topicStatusAtLeastLearning, validateGateDppInput,
  validateGateLectureInput, validateGateMockInput, validateGateProfileInput, validateGatePyqInput,
  validateGateRevisionInput, validateGateSubjectInput, validateGateTopicInput, type FieldErrors,
} from '@/services/gateService';
import { awardPathXP, reversePostedRewards } from '@/services/moduleXP';
import { emitActivityEvent, emitReversalEvent } from '@/services/gamificationOrchestrator';
import { hasErrors } from '@/services/academicValidation';
import { createId } from '@/utils/id';

interface GateStore extends GateLedgerState {
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  saveProfile: (input: GateProfileInput) => { ok: boolean; errors: FieldErrors };
  createSubject: (input: GateSubjectInput) => { ok: boolean; errors: FieldErrors };
  addCatalogueSubjects: (paper: string) => number;
  updateSubject: (id: string, input: GateSubjectInput) => { ok: boolean; errors: FieldErrors };
  deleteSubject: (id: string) => void;
  createTopic: (input: GateTopicInput) => { ok: boolean; errors: FieldErrors };
  updateTopic: (id: string, input: GateTopicInput) => { ok: boolean; errors: FieldErrors };
  setTopicStatus: (id: string, status: GateTopic['status']) => void;
  deleteTopic: (id: string) => void;
  createLecture: (input: GateLectureInput) => { ok: boolean; errors: FieldErrors };
  updateLecture: (id: string, input: GateLectureInput) => { ok: boolean; errors: FieldErrors };
  deleteLecture: (id: string) => void;
  createDpp: (input: GateDppInput) => { ok: boolean; errors: FieldErrors };
  updateDpp: (id: string, input: GateDppInput) => { ok: boolean; errors: FieldErrors };
  deleteDpp: (id: string) => void;
  createPyq: (input: GatePyqInput) => { ok: boolean; errors: FieldErrors };
  updatePyq: (id: string, input: GatePyqInput) => { ok: boolean; errors: FieldErrors };
  deletePyq: (id: string) => void;
  createMock: (input: GateMockInput) => { ok: boolean; errors: FieldErrors };
  updateMock: (id: string, input: GateMockInput) => { ok: boolean; errors: FieldErrors };
  deleteMock: (id: string) => void;
  createRevision: (input: GateRevisionInput) => { ok: boolean; errors: FieldErrors };
  deleteRevision: (id: string) => void;
}

function nowISO(): string { return new Date().toISOString(); }
let hydrationInFlight = false;

export const useGateStore = create<GateStore>()((set, get) => {
  const persist = () => {
    const s = get();
    AsyncStorage.setItem(GATE_STORAGE_KEY, serializeGateSnapshot({
      profile: s.profile, subjects: s.subjects, topics: s.topics, lectures: s.lectures,
      dppSessions: s.dppSessions, pyqSessions: s.pyqSessions, mocks: s.mocks, revisions: s.revisions, history: s.history,
    })).catch((e: unknown) => console.warn('[ASCEND] Failed to persist GATE state', e));
  };
  const commit = (partial: Partial<GateLedgerState>) => { set(partial); persist(); };
  const playerId = () => useProgressionStore.getState().player.id;
  const makeEvent = (type: GateHistoryEventType, title: string, description: string, entityType: GateHistoryEvent['entityType'], entityId: string | null): GateHistoryEvent => ({
    id: createId('gatehist'), playerId: playerId(), type, title, description, entityType, entityId, createdAt: nowISO(),
  });
  const award = (activityId: string, amount: number, title: string, description: string) =>
    awardPathXP({ path: 'gate', activityId, amount, activityTitle: title, description });
  const maybeAwardTopicLearning = (prev: GateTopic | null, next: GateTopic) => {
    if (topicStatusAtLeastLearning(next.status) && !(prev && topicStatusAtLeastLearning(prev.status))) {
      award(topicLearningActivityId(next.id), GATE_XP_REWARDS.topicLearningStage, 'Begin learning a GATE topic', `${next.name} moved to ${next.status}.`);
      emitActivityEvent({ type: 'GATE_TOPIC_LEARNING_STARTED', source: 'gate', sourceActivityId: topicLearningActivityId(next.id), xpAmount: GATE_XP_REWARDS.topicLearningStage, metadata: { kind: 'topic-learning' } });
    }
  };
  // Phase 4: topic assessed + whole-subject completion events (post-commit, real state).
  const maybeEmitTopicCompletion = (prev: GateTopic, next: GateTopic) => {
    if (prev.status === 'assessed' || next.status !== 'assessed') return;
    emitActivityEvent({ type: 'GATE_TOPIC_COMPLETED', source: 'gate', sourceActivityId: `gate-topic-assessed:${next.id}:${nowISO()}`, xpAmount: 0, metadata: { scope: 'topic' } });
    const siblings = get().topics.filter((t) => t.subjectId === next.subjectId);
    if (siblings.length > 0 && siblings.every((t) => t.status === 'assessed')) {
      emitActivityEvent({ type: 'GATE_SUBJECT_COMPLETED', source: 'gate', sourceActivityId: `gate-subject-completed:${next.subjectId}:${nowISO()}`, xpAmount: 0, metadata: { scope: 'subject' } });
    }
  };
  const subjectName = (id: string) => get().subjects.find((s) => s.id === id)?.name ?? 'Subject';
  const topicName = (id: string | null) => (id ? get().topics.find((t) => t.id === id)?.name ?? 'Topic' : 'General');

  return {
    profile: null, subjects: [], topics: [], lectures: [], dppSessions: [], pyqSessions: [], mocks: [], revisions: [], history: [], hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const snap = deserializeGateSnapshot(await AsyncStorage.getItem(GATE_STORAGE_KEY));
        if (snap) set({ ...snap, hasHydrated: true });
        else { set({ hasHydrated: true }); persist(); }
      } catch (e) { console.warn('[ASCEND] Failed to load GATE state', e); set({ hasHydrated: true }); }
      finally { hydrationInFlight = false; }
    },

    saveProfile: (input) => {
      const errors = validateGateProfileInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().profile; const ts = nowISO();
      const profile: GateProfile = {
        id: prev?.id ?? createId('gateprofile'), playerId: playerId(),
        examYear: parseOptionalNumber(input.examYear), paper: input.paper.trim(),
        preparationStartDate: input.preparationStartDate.trim() === '' ? null : input.preparationStartDate.trim(),
        targetScore: parseOptionalNumber(input.targetScore), targetRank: parseOptionalNumber(input.targetRank),
        dailyStudyGoalMinutes: parseOptionalNumber(input.dailyStudyGoalMinutes),
        weeklyStudyGoalMinutes: parseOptionalNumber(input.weeklyStudyGoalMinutes),
        syllabusRule: input.syllabusRule, createdAt: prev?.createdAt ?? ts, updatedAt: ts,
      };
      const event = makeEvent('profile-saved', 'GATE profile saved', `Paper ${profile.paper}${profile.examYear ? ` · ${profile.examYear}` : ''} configured.`, 'profile', profile.id);
      commit({ profile, history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },

    createSubject: (input) => {
      const errors = validateGateSubjectInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const subject: GateSubject = { id: createId('gatesubject'), playerId: playerId(), name: input.name.trim(), code: input.code.trim(), paper: input.paper.trim(), description: input.description.trim(), createdAt: ts, updatedAt: ts };
      const event = makeEvent('subject-created', 'GATE subject added', `${subject.name} was added.`, 'subject', subject.id);
      commit({ subjects: [...get().subjects, subject], history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },

    addCatalogueSubjects: (paper) => {
      const entry = catalogForPaper(paper);
      if (!entry) return 0;
      const existing = new Set(get().subjects.map((s) => s.name.trim().toLowerCase()));
      const ts = nowISO();
      const fresh: GateSubject[] = entry.subjects.filter((n) => !existing.has(n.toLowerCase())).map((name) => ({
        id: createId('gatesubject'), playerId: playerId(), name, code: entry.code, paper: entry.code, description: '', createdAt: ts, updatedAt: ts,
      }));
      if (fresh.length === 0) return 0;
      const event = makeEvent('subject-created', 'Starter subjects added', `${fresh.length} ${entry.name} subjects were added from the editable starter catalogue.`, 'subject', null);
      commit({ subjects: [...get().subjects, ...fresh], history: [event, ...get().history] });
      return fresh.length;
    },

    updateSubject: (id, input) => {
      const errors = validateGateSubjectInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().subjects.find((s) => s.id === id);
      if (!prev) return { ok: false, errors: { subject: 'Subject not found.' } };
      const next = { ...prev, name: input.name.trim(), code: input.code.trim(), paper: input.paper.trim(), description: input.description.trim(), updatedAt: nowISO() };
      const event = makeEvent('subject-updated', 'GATE subject updated', `${next.name} details were edited.`, 'subject', id);
      commit({ subjects: get().subjects.map((s) => (s.id === id ? next : s)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },

    deleteSubject: (id) => {
      const subject = get().subjects.find((s) => s.id === id);
      if (!subject) return;
      const ownTopics = get().topics.filter((t) => t.subjectId === id);
      const topicIds = new Set(ownTopics.map((t) => t.id));
      const ownLectures = get().lectures.filter((l) => l.subjectId === id);
      const ownDpp = get().dppSessions.filter((d) => d.subjectId === id);
      const ownPyq = get().pyqSessions.filter((p) => p.subjectId === id);
      const ownRevisions = get().revisions.filter((r) => topicIds.has(r.topicId));
      const rewardIds = [
        ...ownTopics.map((t) => topicLearningActivityId(t.id)),
        ...ownLectures.map((l) => lectureCompletedActivityId(l.id)),
        ...ownDpp.map((d) => dppActivityId(d.id)),
        ...ownPyq.map((p) => pyqActivityId(p.id)),
        ...ownRevisions.map((r) => revisionActivityId(r.id)),
      ];
      const event = makeEvent('subject-deleted', 'GATE subject deleted', `${subject.name} and its ${ownTopics.length} topics, lectures, practice and revisions were deleted. Related XP was reversed.`, 'subject', id);
      commit({
        subjects: get().subjects.filter((s) => s.id !== id),
        topics: get().topics.filter((t) => t.subjectId !== id),
        lectures: get().lectures.filter((l) => l.subjectId !== id),
        dppSessions: get().dppSessions.filter((d) => d.subjectId !== id),
        pyqSessions: get().pyqSessions.filter((p) => p.subjectId !== id),
        revisions: get().revisions.filter((r) => !topicIds.has(r.topicId)),
        history: [event, ...get().history],
      });
      reversePostedRewards(rewardIds);
    },

    createTopic: (input) => {
      const errors = validateGateTopicInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const topic: GateTopic = {
        id: createId('gatetopic'), playerId: playerId(), subjectId: input.subjectId, name: input.name.trim(),
        description: input.description.trim(), priority: input.priority, status: input.status,
        estimatedHours: parseOptionalNumber(input.estimatedHours) ?? 0, actualHours: parseOptionalNumber(input.actualHours) ?? 0,
        notes: input.notes.trim(), completionDate: input.completionDate.trim() === '' ? null : input.completionDate.trim(),
        createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('topic-created', 'GATE topic added', `${topic.name} (${subjectName(topic.subjectId)}) — ${topic.status}.`, 'topic', topic.id);
      commit({ topics: [...get().topics, topic], history: [event, ...get().history] });
      maybeAwardTopicLearning(null, topic);
      return { ok: true, errors: {} };
    },

    updateTopic: (id, input) => {
      const errors = validateGateTopicInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().topics.find((t) => t.id === id);
      if (!prev) return { ok: false, errors: { topic: 'Topic not found.' } };
      const next: GateTopic = {
        ...prev, subjectId: input.subjectId, name: input.name.trim(), description: input.description.trim(),
        priority: input.priority, status: input.status,
        estimatedHours: parseOptionalNumber(input.estimatedHours) ?? 0, actualHours: parseOptionalNumber(input.actualHours) ?? 0,
        notes: input.notes.trim(), completionDate: input.completionDate.trim() === '' ? null : input.completionDate.trim(),
        updatedAt: nowISO(),
      };
      const statusChanged = prev.status !== next.status;
      const event = makeEvent(statusChanged ? 'topic-status' : 'topic-updated', statusChanged ? 'Topic status changed' : 'GATE topic updated',
        statusChanged ? `${next.name}: ${prev.status} → ${next.status}.` : `${next.name} details were edited.`, 'topic', id);
      commit({ topics: get().topics.map((t) => (t.id === id ? next : t)), history: [event, ...get().history] });
      maybeAwardTopicLearning(prev, next);
      maybeEmitTopicCompletion(prev, next);
      return { ok: true, errors: {} };
    },

    setTopicStatus: (id, status) => {
      const prev = get().topics.find((t) => t.id === id);
      if (!prev || prev.status === status) return;
      const next = { ...prev, status, updatedAt: nowISO() };
      const event = makeEvent('topic-status', 'Topic status changed', `${next.name}: ${prev.status} → ${status}.`, 'topic', id);
      commit({ topics: get().topics.map((t) => (t.id === id ? next : t)), history: [event, ...get().history] });
      maybeAwardTopicLearning(prev, next);
      maybeEmitTopicCompletion(prev, next);
    },

    deleteTopic: (id) => {
      const topic = get().topics.find((t) => t.id === id);
      if (!topic) return;
      const ownRevisions = get().revisions.filter((r) => r.topicId === id);
      const ownLectures = get().lectures.filter((l) => l.topicId === id);
      const ownDpp = get().dppSessions.filter((d) => d.topicId === id);
      const ownPyq = get().pyqSessions.filter((p) => p.topicId === id);
      const event = makeEvent('topic-deleted', 'GATE topic deleted', `${topic.name} was deleted along with its linked sessions and revisions. Related XP was reversed.`, 'topic', id);
      commit({
        topics: get().topics.filter((t) => t.id !== id),
        revisions: get().revisions.filter((r) => r.topicId !== id),
        lectures: get().lectures.map((l) => (l.topicId === id ? { ...l, topicId: null } : l)),
        dppSessions: get().dppSessions.map((d) => (d.topicId === id ? { ...d, topicId: null } : d)),
        pyqSessions: get().pyqSessions.map((p) => (p.topicId === id ? { ...p, topicId: null } : p)),
        history: [event, ...get().history],
      });
      reversePostedRewards([
        topicLearningActivityId(id),
        ...ownRevisions.map((r) => revisionActivityId(r.id)),
      ]);
      // Lectures/DPP/PYQ remain as subject-level records, so their XP is preserved.
      void ownLectures; void ownDpp; void ownPyq;
    },

    createLecture: (input) => {
      const errors = validateGateLectureInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const lecture: GateLecture = {
        id: createId('lecture'), playerId: playerId(), subjectId: input.subjectId,
        topicId: input.topicId === '' ? null : input.topicId, title: input.title.trim(), instructor: input.instructor.trim(),
        durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0, date: input.date.trim(), status: input.status,
        notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent(lecture.status === 'completed' ? 'lecture-completed' : 'lecture-created',
        lecture.status === 'completed' ? 'Lecture completed' : 'Lecture planned',
        `${lecture.title} (${subjectName(lecture.subjectId)}).`, 'lecture', lecture.id);
      commit({ lectures: [...get().lectures, lecture], history: [event, ...get().history] });
      if (lecture.status === 'completed') {
        award(lectureCompletedActivityId(lecture.id), GATE_XP_REWARDS.lectureCompleted, 'Complete a GATE lecture', `${lecture.title} completed.`);
        emitActivityEvent({ type: 'GATE_LECTURE_COMPLETED', source: 'gate', sourceActivityId: lectureCompletedActivityId(lecture.id), xpAmount: GATE_XP_REWARDS.lectureCompleted });
      }
      return { ok: true, errors: {} };
    },

    updateLecture: (id, input) => {
      const errors = validateGateLectureInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().lectures.find((l) => l.id === id);
      if (!prev) return { ok: false, errors: { lecture: 'Lecture not found.' } };
      const next: GateLecture = {
        ...prev, subjectId: input.subjectId, topicId: input.topicId === '' ? null : input.topicId,
        title: input.title.trim(), instructor: input.instructor.trim(),
        durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0, date: input.date.trim(), status: input.status,
        notes: input.notes.trim(), updatedAt: nowISO(),
      };
      const completedNow = prev.status !== 'completed' && next.status === 'completed';
      const uncompleted = prev.status === 'completed' && next.status !== 'completed';
      const event = makeEvent(completedNow ? 'lecture-completed' : 'lecture-updated', completedNow ? 'Lecture completed' : 'Lecture updated',
        completedNow ? `${next.title} marked completed.` : uncompleted ? `${next.title} moved back to planned; reward reversed.` : `${next.title} details were edited.`, 'lecture', id);
      commit({ lectures: get().lectures.map((l) => (l.id === id ? next : l)), history: [event, ...get().history] });
      if (completedNow) {
        award(lectureCompletedActivityId(id), GATE_XP_REWARDS.lectureCompleted, 'Complete a GATE lecture', `${next.title} completed.`);
        emitActivityEvent({ type: 'GATE_LECTURE_COMPLETED', source: 'gate', sourceActivityId: lectureCompletedActivityId(id), xpAmount: GATE_XP_REWARDS.lectureCompleted });
      }
      if (uncompleted) {
        reversePostedRewards([lectureCompletedActivityId(id)]);
        emitReversalEvent({ source: 'gate', sourceActivityIds: [lectureCompletedActivityId(id)], xpAmount: GATE_XP_REWARDS.lectureCompleted, label: 'Lecture uncompleted' });
      }
      return { ok: true, errors: {} };
    },

    deleteLecture: (id) => {
      const lecture = get().lectures.find((l) => l.id === id);
      if (!lecture) return;
      const event = makeEvent('lecture-deleted', 'Lecture deleted', `${lecture.title} was deleted. Its XP reward was reversed if posted.`, 'lecture', id);
      commit({ lectures: get().lectures.filter((l) => l.id !== id), history: [event, ...get().history] });
      reversePostedRewards([lectureCompletedActivityId(id)]);
    },

    createDpp: (input) => {
      const errors = validateGateDppInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const s: GateDppSession = {
        id: createId('dpp'), playerId: playerId(), subjectId: input.subjectId, topicId: input.topicId === '' ? null : input.topicId,
        date: input.date.trim(), attempted: parseOptionalNumber(input.attempted) ?? 0, correct: parseOptionalNumber(input.correct) ?? 0,
        incorrect: parseOptionalNumber(input.incorrect) ?? 0, unattempted: parseOptionalNumber(input.unattempted) ?? 0,
        notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('dpp-created', 'DPP session recorded', `${subjectName(s.subjectId)} · ${topicName(s.topicId)}: ${s.correct}/${s.attempted} correct.`, 'dpp', s.id);
      commit({ dppSessions: [...get().dppSessions, s], history: [event, ...get().history] });
      if (s.attempted > 0) {
        award(dppActivityId(s.id), GATE_XP_REWARDS.dppSession, 'Complete a GATE DPP session', `DPP for ${subjectName(s.subjectId)} recorded.`);
        emitActivityEvent({ type: 'GATE_DPP_COMPLETED', source: 'gate', sourceActivityId: dppActivityId(s.id), xpAmount: GATE_XP_REWARDS.dppSession });
      }
      return { ok: true, errors: {} };
    },
    updateDpp: (id, input) => {
      const errors = validateGateDppInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().dppSessions.find((d) => d.id === id);
      if (!prev) return { ok: false, errors: { dpp: 'DPP session not found.' } };
      const next: GateDppSession = { ...prev, subjectId: input.subjectId, topicId: input.topicId === '' ? null : input.topicId, date: input.date.trim(), attempted: parseOptionalNumber(input.attempted) ?? 0, correct: parseOptionalNumber(input.correct) ?? 0, incorrect: parseOptionalNumber(input.incorrect) ?? 0, unattempted: parseOptionalNumber(input.unattempted) ?? 0, notes: input.notes.trim(), updatedAt: nowISO() };
      const event = makeEvent('dpp-updated', 'DPP session updated', 'DPP details were edited. Editing never awards XP.', 'dpp', id);
      commit({ dppSessions: get().dppSessions.map((d) => (d.id === id ? next : d)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },
    deleteDpp: (id) => {
      if (!get().dppSessions.some((d) => d.id === id)) return;
      const event = makeEvent('dpp-deleted', 'DPP session deleted', 'DPP session was deleted. Its XP reward was reversed.', 'dpp', id);
      commit({ dppSessions: get().dppSessions.filter((d) => d.id !== id), history: [event, ...get().history] });
      reversePostedRewards([dppActivityId(id)]);
      emitReversalEvent({ source: 'gate', sourceActivityIds: [dppActivityId(id)], xpAmount: GATE_XP_REWARDS.dppSession, label: 'DPP session deleted' });
    },

    createPyq: (input) => {
      const errors = validateGatePyqInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const s: GatePyqSession = {
        id: createId('pyq'), playerId: playerId(), year: parseOptionalNumber(input.year) ?? 0, subjectId: input.subjectId,
        topicId: input.topicId === '' ? null : input.topicId, date: input.date.trim(),
        attempted: parseOptionalNumber(input.attempted) ?? 0, correct: parseOptionalNumber(input.correct) ?? 0,
        incorrect: parseOptionalNumber(input.incorrect) ?? 0, difficulty: input.difficulty, notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('pyq-created', 'PYQ session recorded', `${s.year} PYQs (${subjectName(s.subjectId)}): ${s.correct}/${s.attempted} correct.`, 'pyq', s.id);
      commit({ pyqSessions: [...get().pyqSessions, s], history: [event, ...get().history] });
      if (s.attempted > 0) {
        award(pyqActivityId(s.id), GATE_XP_REWARDS.pyqSession, 'Complete a GATE PYQ session', `${s.year} PYQ session recorded.`);
        emitActivityEvent({ type: 'GATE_PYQ_COMPLETED', source: 'gate', sourceActivityId: pyqActivityId(s.id), xpAmount: GATE_XP_REWARDS.pyqSession, metadata: { attempted: s.attempted } });
      }
      return { ok: true, errors: {} };
    },
    updatePyq: (id, input) => {
      const errors = validateGatePyqInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().pyqSessions.find((p) => p.id === id);
      if (!prev) return { ok: false, errors: { pyq: 'PYQ session not found.' } };
      const next: GatePyqSession = { ...prev, year: parseOptionalNumber(input.year) ?? 0, subjectId: input.subjectId, topicId: input.topicId === '' ? null : input.topicId, date: input.date.trim(), attempted: parseOptionalNumber(input.attempted) ?? 0, correct: parseOptionalNumber(input.correct) ?? 0, incorrect: parseOptionalNumber(input.incorrect) ?? 0, difficulty: input.difficulty, notes: input.notes.trim(), updatedAt: nowISO() };
      const event = makeEvent('pyq-updated', 'PYQ session updated', 'PYQ details were edited. Editing never awards XP.', 'pyq', id);
      commit({ pyqSessions: get().pyqSessions.map((p) => (p.id === id ? next : p)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },
    deletePyq: (id) => {
      if (!get().pyqSessions.some((p) => p.id === id)) return;
      const event = makeEvent('pyq-deleted', 'PYQ session deleted', 'PYQ session was deleted. Its XP reward was reversed.', 'pyq', id);
      commit({ pyqSessions: get().pyqSessions.filter((p) => p.id !== id), history: [event, ...get().history] });
      reversePostedRewards([pyqActivityId(id)]);
      emitReversalEvent({ source: 'gate', sourceActivityIds: [pyqActivityId(id)], xpAmount: GATE_XP_REWARDS.pyqSession, label: 'PYQ session deleted' });
    },

    createMock: (input) => {
      const errors = validateGateMockInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const m: GateMockTest = {
        id: createId('mock'), playerId: playerId(), name: input.name.trim(), date: input.date.trim(),
        totalMarks: parseOptionalNumber(input.totalMarks) ?? 0, marksObtained: parseOptionalNumber(input.marksObtained) ?? 0,
        attempted: parseOptionalNumber(input.attempted) ?? 0, correct: parseOptionalNumber(input.correct) ?? 0,
        incorrect: parseOptionalNumber(input.incorrect) ?? 0, unattempted: parseOptionalNumber(input.unattempted) ?? 0,
        durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0, notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('mock-created', 'Mock test recorded', `${m.name}: ${m.marksObtained}/${m.totalMarks} marks.`, 'mock', m.id);
      commit({ mocks: [...get().mocks, m], history: [event, ...get().history] });
      award(mockActivityId(m.id), GATE_XP_REWARDS.mockTest, 'Complete a GATE mock test', `${m.name} recorded.`);
      emitActivityEvent({ type: 'GATE_MOCK_COMPLETED', source: 'gate', sourceActivityId: mockActivityId(m.id), xpAmount: GATE_XP_REWARDS.mockTest });
      return { ok: true, errors: {} };
    },
    updateMock: (id, input) => {
      const errors = validateGateMockInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().mocks.find((m) => m.id === id);
      if (!prev) return { ok: false, errors: { mock: 'Mock test not found.' } };
      const next: GateMockTest = { ...prev, name: input.name.trim(), date: input.date.trim(), totalMarks: parseOptionalNumber(input.totalMarks) ?? 0, marksObtained: parseOptionalNumber(input.marksObtained) ?? 0, attempted: parseOptionalNumber(input.attempted) ?? 0, correct: parseOptionalNumber(input.correct) ?? 0, incorrect: parseOptionalNumber(input.incorrect) ?? 0, unattempted: parseOptionalNumber(input.unattempted) ?? 0, durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0, notes: input.notes.trim(), updatedAt: nowISO() };
      const event = makeEvent('mock-updated', 'Mock test updated', 'Mock details were edited. Editing never awards XP.', 'mock', id);
      commit({ mocks: get().mocks.map((m) => (m.id === id ? next : m)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },
    deleteMock: (id) => {
      if (!get().mocks.some((m) => m.id === id)) return;
      const event = makeEvent('mock-deleted', 'Mock test deleted', 'Mock test was deleted. Its XP reward was reversed.', 'mock', id);
      commit({ mocks: get().mocks.filter((m) => m.id !== id), history: [event, ...get().history] });
      reversePostedRewards([mockActivityId(id)]);
      emitReversalEvent({ source: 'gate', sourceActivityIds: [mockActivityId(id)], xpAmount: GATE_XP_REWARDS.mockTest, label: 'Mock test deleted' });
    },

    createRevision: (input) => {
      const errors = validateGateRevisionInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const existing = get().revisions.filter((r) => r.topicId === input.topicId);
      const ts = nowISO();
      const r: GateRevision = {
        id: createId('revision'), playerId: playerId(), topicId: input.topicId,
        revisionNumber: existing.length + 1, date: input.date.trim(),
        durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0,
        confidence: parseOptionalNumber(input.confidence), notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('revision-created', 'Revision recorded', `${topicName(r.topicId)} — revision #${r.revisionNumber}.`, 'revision', r.id);
      commit({ revisions: [...get().revisions, r], history: [event, ...get().history] });
      award(revisionActivityId(r.id), GATE_XP_REWARDS.revisionSession, 'Complete a GATE revision session', `Revision #${r.revisionNumber} for ${topicName(r.topicId)} recorded.`);
      emitActivityEvent({ type: 'GATE_REVISION_COMPLETED', source: 'gate', sourceActivityId: revisionActivityId(r.id), xpAmount: GATE_XP_REWARDS.revisionSession, metadata: { kind: 'revision' } });
      return { ok: true, errors: {} };
    },
    deleteRevision: (id) => {
      if (!get().revisions.some((r) => r.id === id)) return;
      const event = makeEvent('revision-deleted', 'Revision deleted', 'Revision was deleted. Its XP reward was reversed.', 'revision', id);
      commit({ revisions: get().revisions.filter((r) => r.id !== id), history: [event, ...get().history] });
      reversePostedRewards([revisionActivityId(id)]);
      emitReversalEvent({ source: 'gate', sourceActivityIds: [revisionActivityId(id)], xpAmount: GATE_XP_REWARDS.revisionSession, label: 'Revision deleted' });
    },
  };
});

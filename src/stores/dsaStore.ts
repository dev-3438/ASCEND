import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import {
  DSA_XP_REWARDS, MAX_REVISION_REWARDS_PER_PROBLEM,
  contestActivityId, problemRevisionActivityId, problemSolvedActivityId, sessionActivityId,
} from '@/constants/dsa';
import type {
  ContestInput, DsaContest, DsaHistoryEvent, DsaHistoryEventType, DsaPracticeSession,
  DsaProblem, ProblemInput, SessionInput,
} from '@/types/dsa';
import { useProgressionStore } from '@/stores/progressionStore';
import { deserializeDsaSnapshot, serializeDsaSnapshot, DSA_STORAGE_KEY, type DsaLedgerState } from '@/services/dsaPersistence';
import {
  findDuplicateProblem, isSolvedProblem, parseOptionalNumber, validateContestInput,
  validateProblemInput, validateSessionInput, type FieldErrors,
} from '@/services/dsaService';
import { awardPathXP, reversePostedRewards } from '@/services/moduleXP';
import { emitActivityEvent, emitReversalEvent } from '@/services/gamificationOrchestrator';
import { hasErrors } from '@/services/academicValidation';
import { createId } from '@/utils/id';

interface DsaStore extends DsaLedgerState {
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  createProblem: (input: ProblemInput) => { ok: boolean; errors: FieldErrors };
  updateProblem: (id: string, input: ProblemInput) => { ok: boolean; errors: FieldErrors };
  deleteProblem: (id: string) => void;
  recordRevision: (problemId: string) => { ok: boolean; errors: string[] };
  createContest: (input: ContestInput) => { ok: boolean; errors: FieldErrors };
  updateContest: (id: string, input: ContestInput) => { ok: boolean; errors: FieldErrors };
  deleteContest: (id: string) => void;
  createSession: (input: SessionInput) => { ok: boolean; errors: FieldErrors };
  updateSession: (id: string, input: SessionInput) => { ok: boolean; errors: FieldErrors };
  deleteSession: (id: string) => void;
}

function nowISO(): string { return new Date().toISOString(); }
let hydrationInFlight = false;

export const useDsaStore = create<DsaStore>()((set, get) => {
  const persist = () => {
    const s = get();
    AsyncStorage.setItem(DSA_STORAGE_KEY, serializeDsaSnapshot({ problems: s.problems, contests: s.contests, sessions: s.sessions, history: s.history }))
      .catch((e: unknown) => console.warn('[ASCEND] Failed to persist DSA state', e));
  };
  const commit = (partial: Partial<DsaLedgerState>) => { set(partial); persist(); };
  const playerId = () => useProgressionStore.getState().player.id;
  const makeEvent = (type: DsaHistoryEventType, title: string, description: string, entityType: DsaHistoryEvent['entityType'], entityId: string | null): DsaHistoryEvent => ({
    id: createId('dsahist'), playerId: playerId(), type, title, description, entityType, entityId, createdAt: nowISO(),
  });
  const awardSolved = (p: DsaProblem) => {
    awardPathXP({
      path: 'dsa', activityId: problemSolvedActivityId(p.id), amount: DSA_XP_REWARDS[p.difficulty],
      activityTitle: `Solve ${p.difficulty} DSA problem`, description: `${p.title} (${p.platform}) marked solved.`,
    });
    emitActivityEvent({ type: 'DSA_PROBLEM_SOLVED', source: 'dsa', sourceActivityId: problemSolvedActivityId(p.id), xpAmount: DSA_XP_REWARDS[p.difficulty], metadata: { difficulty: p.difficulty, topic: p.topic } });
  };
  const solvedXPAmount = (p: DsaProblem): number =>
    DSA_XP_REWARDS[p.difficulty] + Math.min(p.revisionCount, MAX_REVISION_REWARDS_PER_PROBLEM) * DSA_XP_REWARDS.revision;
  const problemRewardIds = (p: DsaProblem): string[] => {
    const ids = [problemSolvedActivityId(p.id)];
    for (let i = 1; i <= p.revisionCount; i++) ids.push(problemRevisionActivityId(p.id, i));
    return ids;
  };
  const toProblem = (input: ProblemInput, base: DsaProblem): DsaProblem => ({
    ...base,
    title: input.title.trim(), platform: input.platform.trim(),
    url: input.url.trim() === '' ? null : input.url.trim(),
    difficulty: input.difficulty, topic: input.topic.trim(), subtopic: input.subtopic.trim(),
    dateSolved: input.dateSolved.trim() === '' ? null : input.dateSolved.trim(),
    timeTakenMinutes: parseOptionalNumber(input.timeTakenMinutes),
    notes: input.notes.trim(), solutionReference: input.solutionReference.trim(),
    status: input.status, attempts: parseOptionalNumber(input.attempts) ?? 0,
    updatedAt: nowISO(),
  });
  const duplicateError = (input: ProblemInput, excludeId?: string) => {
    const dup = findDuplicateProblem(get().problems, { title: input.title, platform: input.platform, url: input.url.trim() === '' ? null : input.url.trim() }, excludeId);
    return dup ? { title: `Looks like a duplicate of “${dup.title}” (${dup.platform}). Edit that record instead.` } : {};
  };

  return {
    problems: [], contests: [], sessions: [], history: [], hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const snap = deserializeDsaSnapshot(await AsyncStorage.getItem(DSA_STORAGE_KEY));
        if (snap) set({ problems: snap.problems, contests: snap.contests, sessions: snap.sessions, history: snap.history, hasHydrated: true });
        else { set({ hasHydrated: true }); persist(); }
      } catch (e) { console.warn('[ASCEND] Failed to load DSA state', e); set({ hasHydrated: true }); }
      finally { hydrationInFlight = false; }
    },

    createProblem: (input) => {
      const errors = { ...validateProblemInput(input), ...duplicateError(input) };
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const problem: DsaProblem = {
        id: createId('problem'), playerId: playerId(), title: input.title.trim(), platform: input.platform.trim(),
        url: input.url.trim() === '' ? null : input.url.trim(), difficulty: input.difficulty, topic: input.topic.trim(),
        subtopic: input.subtopic.trim(), dateSolved: input.dateSolved.trim() === '' ? null : input.dateSolved.trim(),
        timeTakenMinutes: parseOptionalNumber(input.timeTakenMinutes), notes: input.notes.trim(),
        solutionReference: input.solutionReference.trim(), status: input.status,
        attempts: parseOptionalNumber(input.attempts) ?? 0, revisionCount: 0, createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent(isSolvedProblem(problem) ? 'problem-solved' : 'problem-created',
        isSolvedProblem(problem) ? 'Problem solved' : 'Problem recorded',
        `${problem.title} (${problem.platform} · ${problem.difficulty} · ${problem.topic}) — ${problem.status}.`,
        'problem', problem.id);
      commit({ problems: [...get().problems, problem], history: [event, ...get().history] });
      if (isSolvedProblem(problem)) awardSolved(problem);
      return { ok: true, errors: {} };
    },

    updateProblem: (id, input) => {
      const errors = { ...validateProblemInput(input), ...duplicateError(input, id) };
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().problems.find((p) => p.id === id);
      if (!prev) return { ok: false, errors: { problem: 'Problem not found.' } };
      const next = toProblem(input, prev);
      const wasSolved = isSolvedProblem(prev); const nowSolved = isSolvedProblem(next);
      let type: DsaHistoryEventType = 'problem-updated'; let desc = `${next.title} details were edited. Editing never awards XP.`;
      if (!wasSolved && nowSolved) { type = 'problem-solved'; desc = `${next.title} was marked solved.`; }
      if (wasSolved && !nowSolved) { type = 'problem-invalidated'; desc = `${next.title} moved to ${next.status}; its solve reward was reversed.`; }
      const event = makeEvent(type, type === 'problem-solved' ? 'Problem solved' : type === 'problem-invalidated' ? 'Solve invalidated' : 'Problem updated', desc, 'problem', id);
      commit({ problems: get().problems.map((p) => (p.id === id ? next : p)), history: [event, ...get().history] });
      if (!wasSolved && nowSolved) awardSolved(next);
      if (wasSolved && !nowSolved) {
        reversePostedRewards(problemRewardIds(next));
        emitReversalEvent({ source: 'dsa', sourceActivityIds: problemRewardIds(next), xpAmount: solvedXPAmount(prev), label: 'Problem solve invalidated' });
      }
      return { ok: true, errors: {} };
    },

    deleteProblem: (id) => {
      const problem = get().problems.find((p) => p.id === id);
      if (!problem) return;
      const event = makeEvent('problem-deleted', 'Problem deleted', `${problem.title} was deleted. Its XP rewards were reversed; this history entry is preserved.`, 'problem', id);
      commit({ problems: get().problems.filter((p) => p.id !== id), history: [event, ...get().history] });
      reversePostedRewards(problemRewardIds(problem));
      emitReversalEvent({ source: 'dsa', sourceActivityIds: problemRewardIds(problem), xpAmount: solvedXPAmount(problem), label: 'Problem deleted' });
    },

    recordRevision: (problemId) => {
      const prev = get().problems.find((p) => p.id === problemId);
      if (!prev) return { ok: false, errors: ['Problem not found.'] };
      if (!isSolvedProblem(prev)) return { ok: false, errors: ['Only a solved problem can be logged as revisited. Mark it solved first.'] };
      const next: DsaProblem = { ...prev, status: 'revisited', revisionCount: prev.revisionCount + 1, updatedAt: nowISO() };
      const event = makeEvent('problem-revisited', 'Problem revisited', `${next.title} revision #${next.revisionCount} was documented.`, 'problem', problemId);
      commit({ problems: get().problems.map((p) => (p.id === problemId ? next : p)), history: [event, ...get().history] });
      if (next.revisionCount <= MAX_REVISION_REWARDS_PER_PROBLEM) {
        awardPathXP({ path: 'dsa', activityId: problemRevisionActivityId(problemId, next.revisionCount), amount: DSA_XP_REWARDS.revision, activityTitle: 'Revisit and document a solution', description: `${next.title} revision #${next.revisionCount} documented.` });
        emitActivityEvent({ type: 'DSA_PROBLEM_REVISED', source: 'dsa', sourceActivityId: problemRevisionActivityId(problemId, next.revisionCount), xpAmount: DSA_XP_REWARDS.revision, metadata: { difficulty: next.difficulty } });
      }
      return { ok: true, errors: [] };
    },

    createContest: (input) => {
      const errors = validateContestInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const contest: DsaContest = {
        id: createId('contest'), playerId: playerId(), name: input.name.trim(), platform: input.platform.trim(),
        date: input.date.trim(), problemsAttempted: parseOptionalNumber(input.problemsAttempted) ?? 0,
        problemsSolved: parseOptionalNumber(input.problemsSolved) ?? 0, rank: parseOptionalNumber(input.rank),
        ratingBefore: parseOptionalNumber(input.ratingBefore), ratingAfter: parseOptionalNumber(input.ratingAfter),
        notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('contest-created', 'Contest recorded', `${contest.name} (${contest.platform}): ${contest.problemsSolved}/${contest.problemsAttempted} solved.`, 'contest', contest.id);
      commit({ contests: [...get().contests, contest], history: [event, ...get().history] });
      if (contest.problemsAttempted > 0) {
        awardPathXP({ path: 'dsa', activityId: contestActivityId(contest.id), amount: DSA_XP_REWARDS.contestMilestone, activityTitle: 'Complete a coding contest', description: `${contest.name} recorded.` });
        emitActivityEvent({ type: 'DSA_CONTEST_COMPLETED', source: 'dsa', sourceActivityId: contestActivityId(contest.id), xpAmount: DSA_XP_REWARDS.contestMilestone, metadata: { kind: 'contest' } });
      }
      return { ok: true, errors: {} };
    },

    updateContest: (id, input) => {
      const errors = validateContestInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().contests.find((c) => c.id === id);
      if (!prev) return { ok: false, errors: { contest: 'Contest not found.' } };
      const next: DsaContest = {
        ...prev, name: input.name.trim(), platform: input.platform.trim(), date: input.date.trim(),
        problemsAttempted: parseOptionalNumber(input.problemsAttempted) ?? 0, problemsSolved: parseOptionalNumber(input.problemsSolved) ?? 0,
        rank: parseOptionalNumber(input.rank), ratingBefore: parseOptionalNumber(input.ratingBefore),
        ratingAfter: parseOptionalNumber(input.ratingAfter), notes: input.notes.trim(), updatedAt: nowISO(),
      };
      const event = makeEvent('contest-updated', 'Contest updated', `${next.name} details were edited. Editing never awards XP.`, 'contest', id);
      commit({ contests: get().contests.map((c) => (c.id === id ? next : c)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },

    deleteContest: (id) => {
      const contest = get().contests.find((c) => c.id === id);
      if (!contest) return;
      const event = makeEvent('contest-deleted', 'Contest deleted', `${contest.name} was deleted. Its XP reward was reversed.`, 'contest', id);
      commit({ contests: get().contests.filter((c) => c.id !== id), history: [event, ...get().history] });
      reversePostedRewards([contestActivityId(id)]);
      emitReversalEvent({ source: 'dsa', sourceActivityIds: [contestActivityId(id)], xpAmount: DSA_XP_REWARDS.contestMilestone, label: 'Contest deleted' });
    },

    createSession: (input) => {
      const errors = validateSessionInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const session: DsaPracticeSession = {
        id: createId('session'), playerId: playerId(), date: input.date.trim(),
        durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0,
        topicsPracticed: input.topicsPracticed.split(',').map((t) => t.trim()).filter(Boolean),
        problemsAttempted: parseOptionalNumber(input.problemsAttempted) ?? 0,
        problemsSolved: parseOptionalNumber(input.problemsSolved) ?? 0,
        notes: input.notes.trim(), createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('session-created', 'Practice session logged', `${session.durationMinutes} min · ${session.problemsSolved}/${session.problemsAttempted} solved.`, 'session', session.id);
      commit({ sessions: [...get().sessions, session], history: [event, ...get().history] });
      awardPathXP({ path: 'dsa', activityId: sessionActivityId(session.id), amount: DSA_XP_REWARDS.practiceSession, activityTitle: 'Complete a DSA practice session', description: `Practice session on ${session.date} logged.` });
      emitActivityEvent({ type: 'DSA_PRACTICE_SESSION_COMPLETED', source: 'dsa', sourceActivityId: sessionActivityId(session.id), xpAmount: DSA_XP_REWARDS.practiceSession, metadata: { kind: 'dsa-session' } });
      return { ok: true, errors: {} };
    },

    updateSession: (id, input) => {
      const errors = validateSessionInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().sessions.find((s) => s.id === id);
      if (!prev) return { ok: false, errors: { session: 'Session not found.' } };
      const next: DsaPracticeSession = {
        ...prev, date: input.date.trim(), durationMinutes: parseOptionalNumber(input.durationMinutes) ?? 0,
        topicsPracticed: input.topicsPracticed.split(',').map((t) => t.trim()).filter(Boolean),
        problemsAttempted: parseOptionalNumber(input.problemsAttempted) ?? 0,
        problemsSolved: parseOptionalNumber(input.problemsSolved) ?? 0,
        notes: input.notes.trim(), updatedAt: nowISO(),
      };
      const event = makeEvent('session-updated', 'Practice session updated', 'Session details were edited. Editing never awards XP.', 'session', id);
      commit({ sessions: get().sessions.map((s) => (s.id === id ? next : s)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },

    deleteSession: (id) => {
      if (!get().sessions.some((s) => s.id === id)) return;
      const event = makeEvent('session-deleted', 'Practice session deleted', 'Session was deleted. Its XP reward was reversed.', 'session', id);
      commit({ sessions: get().sessions.filter((s) => s.id !== id), history: [event, ...get().history] });
      reversePostedRewards([sessionActivityId(id)]);
      emitReversalEvent({ source: 'dsa', sourceActivityIds: [sessionActivityId(id)], xpAmount: DSA_XP_REWARDS.practiceSession, label: 'Practice session deleted' });
    },
  };
});

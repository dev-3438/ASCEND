import type {
  GateDppInput, GateDppSession, GateLectureInput, GateMockInput, GateMockTest, GateProfileInput,
  GatePyqInput, GatePyqSession, GateRevision, GateRevisionInput, GateSubject, GateTopic,
  GateTopicInput, SyllabusRule,
} from '@/types/gate';
import { GATE_PAPER_CATALOG } from '@/constants/gate';
import { isValidDateKey, parseOptionalNumber, type FieldErrors } from '@/services/academicValidation';
import { addDaysToKey } from '@/utils/dates';

export { isValidDateKey, parseOptionalNumber };
export type { FieldErrors };

function reqText(e: FieldErrors, key: string, v: string, label: string): void {
  if (v.trim() === '') e[key] = `${label} is required.`;
}
function nonNegInt(e: FieldErrors, key: string, text: string, label: string, required = true): number | null {
  const t = text.trim();
  if (t === '') { if (required) e[key] = `${label} is required.`; return null; }
  const v = Number(t);
  if (!Number.isFinite(v) || v < 0 || !Number.isInteger(v)) { e[key] = `${label} must be a whole number of 0 or more.`; return null; }
  return v;
}
function nonNegNum(e: FieldErrors, key: string, text: string, label: string): number | null {
  const t = text.trim(); if (t === '') return null;
  const v = Number(t);
  if (!Number.isFinite(v) || v < 0) { e[key] = `${label} cannot be negative.`; return null; }
  return v;
}
function dateField(e: FieldErrors, key: string, text: string, label: string, required: boolean): void {
  if (text.trim() === '') { if (required) e[key] = `${label} is required (YYYY-MM-DD).`; return; }
  if (!isValidDateKey(text)) e[key] = `${label} must use YYYY-MM-DD format.`;
}

export function validateGateProfileInput(input: GateProfileInput): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'paper', input.paper, 'GATE paper');
  const year = parseOptionalNumber(input.examYear);
  if (input.examYear.trim() !== '' && (year === null || year < 2000 || year > 2100 || !Number.isInteger(year))) e.examYear = 'Exam year must be a 4-digit year.';
  dateField(e, 'preparationStartDate', input.preparationStartDate, 'Preparation start date', false);
  nonNegNum(e, 'targetScore', input.targetScore, 'Target score');
  nonNegInt(e, 'targetRank', input.targetRank, 'Target rank', false);
  nonNegInt(e, 'dailyStudyGoalMinutes', input.dailyStudyGoalMinutes, 'Daily study goal', false);
  nonNegInt(e, 'weeklyStudyGoalMinutes', input.weeklyStudyGoalMinutes, 'Weekly study goal', false);
  return e;
}
export function validateGateSubjectInput(input: { name: string; paper: string }): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'name', input.name, 'Subject name');
  reqText(e, 'paper', input.paper, 'Paper');
  return e;
}
export function validateGateTopicInput(input: GateTopicInput): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'subjectId', input.subjectId, 'Subject');
  reqText(e, 'name', input.name, 'Topic name');
  nonNegNum(e, 'estimatedHours', input.estimatedHours, 'Estimated hours');
  nonNegNum(e, 'actualHours', input.actualHours, 'Actual hours');
  dateField(e, 'completionDate', input.completionDate, 'Completion date', false);
  return e;
}
export function validateGateLectureInput(input: GateLectureInput): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'subjectId', input.subjectId, 'Subject');
  reqText(e, 'title', input.title, 'Lecture title');
  const mins = nonNegInt(e, 'durationMinutes', input.durationMinutes, 'Duration');
  if (mins !== null && input.durationMinutes.trim() !== '' && mins === 0) e.durationMinutes = 'Duration must be greater than 0.';
  dateField(e, 'date', input.date, 'Date', true);
  return e;
}
function validateCounts(e: FieldErrors, attemptedText: string, correctText: string, incorrectText: string, unattemptedText?: string): void {
  const attempted = nonNegInt(e, 'attempted', attemptedText, 'Attempted', true);
  const correct = nonNegInt(e, 'correct', correctText, 'Correct', true);
  const incorrect = nonNegInt(e, 'incorrect', incorrectText, 'Incorrect', true);
  if (unattemptedText !== undefined) nonNegInt(e, 'unattempted', unattemptedText, 'Unattempted', true);
  if (attempted !== null && correct !== null && incorrect !== null && correct + incorrect > attempted) {
    e.correct = 'Correct + incorrect cannot exceed attempted.';
  }
}
export function validateGateDppInput(input: GateDppInput): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'subjectId', input.subjectId, 'Subject');
  dateField(e, 'date', input.date, 'Date', true);
  validateCounts(e, input.attempted, input.correct, input.incorrect, input.unattempted);
  return e;
}
export function validateGatePyqInput(input: GatePyqInput): FieldErrors {
  const e: FieldErrors = {};
  const year = parseOptionalNumber(input.year);
  if (year === null || year < 1990 || year > 2100 || !Number.isInteger(year)) e.year = 'PYQ year must be a 4-digit year.';
  reqText(e, 'subjectId', input.subjectId, 'Subject');
  dateField(e, 'date', input.date, 'Date', true);
  validateCounts(e, input.attempted, input.correct, input.incorrect);
  return e;
}
export function validateGateMockInput(input: GateMockInput): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'name', input.name, 'Mock test name');
  dateField(e, 'date', input.date, 'Date', true);
  const total = nonNegNum(e, 'totalMarks', input.totalMarks, 'Total marks');
  if (total !== null && (!input.totalMarks.trim() || total <= 0)) e.totalMarks = 'Total marks must be greater than 0.';
  const obtained = nonNegNum(e, 'marksObtained', input.marksObtained, 'Marks obtained');
  if (input.marksObtained.trim() === '') e.marksObtained = 'Marks obtained is required.';
  if (total !== null && obtained !== null && obtained > total) e.marksObtained = 'Marks obtained cannot exceed total marks.';
  validateCounts(e, input.attempted, input.correct, input.incorrect, input.unattempted);
  nonNegInt(e, 'durationMinutes', input.durationMinutes, 'Duration', false);
  return e;
}
export function validateGateRevisionInput(input: GateRevisionInput): FieldErrors {
  const e: FieldErrors = {};
  reqText(e, 'topicId', input.topicId, 'Topic');
  dateField(e, 'date', input.date, 'Date', true);
  const mins = nonNegInt(e, 'durationMinutes', input.durationMinutes, 'Time spent');
  if (mins !== null && input.durationMinutes.trim() !== '' && mins === 0) e.durationMinutes = 'Time spent must be greater than 0.';
  if (input.confidence.trim() !== '') {
    const c = parseOptionalNumber(input.confidence);
    if (c === null || c < 1 || c > 5 || !Number.isInteger(c)) e.confidence = 'Confidence must be a whole number from 1 to 5.';
  }
  return e;
}

/** Accuracy percentage; null when nothing was attempted (never divides by zero). */
export function calcAccuracy(correct: number, attempted: number): number | null {
  if (!(attempted > 0)) return null;
  return (correct / attempted) * 100;
}
export function mockPercentage(m: GateMockTest): number | null {
  if (!(m.totalMarks > 0)) return null;
  return (m.marksObtained / m.totalMarks) * 100;
}

/** Completion weight of one topic under the configured rule. Learning alone never counts as fully complete. */
export function topicCompletionWeight(status: GateTopic['status'], rule: SyllabusRule): number {
  if (rule === 'assessed-only') return status === 'assessed' ? 1 : 0;
  switch (status) {
    case 'assessed': return 1;
    case 'revised': return 0.85;
    case 'practiced': return 0.6;
    case 'learning': return 0.25;
    default: return 0;
  }
}

export function subjectProgressPercent(topics: readonly GateTopic[], rule: SyllabusRule): number {
  if (topics.length === 0) return 0;
  const sum = topics.reduce((s, t) => s + topicCompletionWeight(t.status, rule), 0);
  return (sum / topics.length) * 100;
}

export interface GateSummary {
  syllabusPercent: number;
  totalTopics: number;
  assessedTopics: number;
  topicsByStatus: Record<GateTopic['status'], number>;
  totalSubjects: number;
  totalStudyMinutes: number;
  lecturesCompleted: number;
  lecturesPlanned: number;
  dppSessions: number;
  dppAccuracy: number | null;
  dppAttempted: number; dppCorrect: number;
  pyqSessions: number;
  pyqAccuracy: number | null;
  pyqAttempted: number; pyqCorrect: number;
  pyqByYear: { label: string; count: number }[];
  mocks: number;
  mockAveragePercent: number | null;
  mockAverageAccuracy: number | null;
  bestMockPercent: number | null;
  revisions: number;
  revisedTopicCount: number;
  revisionCoveragePercent: number;
  notRecentlyRevised: GateTopic[];
  subjectProgress: { subject: GateSubject; percent: number; topicCount: number }[];
  recentMocks: GateMockTest[];
}

export function getGateSummary(input: {
  subjects: readonly GateSubject[];
  topics: readonly GateTopic[];
  lectures: readonly { status: string; durationMinutes: number }[];
  dpp: readonly GateDppSession[];
  pyq: readonly GatePyqSession[];
  mocks: readonly GateMockTest[];
  revisions: readonly GateRevision[];
  rule: SyllabusRule;
  todayKey: string;
}): GateSummary {
  const { subjects, topics, lectures, dpp, pyq, mocks, revisions, rule, todayKey } = input;
  const topicsByStatus: Record<GateTopic['status'], number> = { 'not-started': 0, learning: 0, practiced: 0, revised: 0, assessed: 0 };
  for (const t of topics) topicsByStatus[t.status] += 1;

  const dppAttempted = dpp.reduce((s, x) => s + x.attempted, 0);
  const dppCorrect = dpp.reduce((s, x) => s + x.correct, 0);
  const pyqAttempted = pyq.reduce((s, x) => s + x.attempted, 0);
  const pyqCorrect = pyq.reduce((s, x) => s + x.correct, 0);

  const percents = mocks.map(mockPercentage).filter((v): v is number => v !== null);
  const accuracies = mocks.map((m) => calcAccuracy(m.correct, m.attempted)).filter((v): v is number => v !== null);

  const lastRevisionByTopic = new Map<string, string>();
  for (const r of revisions) {
    const cur = lastRevisionByTopic.get(r.topicId);
    if (!cur || r.date > cur) lastRevisionByTopic.set(r.topicId, r.date);
  }
  const staleCutoff = addDaysToKey(todayKey, -30);
  const notRecentlyRevised = topics.filter((t) => {
    if (t.status === 'not-started') return false;
    const last = lastRevisionByTopic.get(t.id);
    return !last || last < staleCutoff;
  });

  const pyqYearMap = new Map<number, number>();
  for (const p of pyq) pyqYearMap.set(p.year, (pyqYearMap.get(p.year) ?? 0) + p.attempted);
  const pyqByYear = [...pyqYearMap.entries()].sort((a, b) => a[0] - b[0]).map(([y, count]) => ({ label: String(y), count }));

  const studyMinutes =
    lectures.filter((l) => l.status === 'completed').reduce((s, l) => s + l.durationMinutes, 0) +
    topics.reduce((s, t) => s + t.actualHours * 60, 0) +
    revisions.reduce((s, r) => s + r.durationMinutes, 0);

  return {
    syllabusPercent: subjectProgressPercent(topics, rule),
    totalTopics: topics.length,
    assessedTopics: topicsByStatus.assessed,
    topicsByStatus,
    totalSubjects: subjects.length,
    totalStudyMinutes: studyMinutes,
    lecturesCompleted: lectures.filter((l) => l.status === 'completed').length,
    lecturesPlanned: lectures.filter((l) => l.status === 'planned').length,
    dppSessions: dpp.length,
    dppAccuracy: calcAccuracy(dppCorrect, dppAttempted),
    dppAttempted, dppCorrect,
    pyqSessions: pyq.length,
    pyqAccuracy: calcAccuracy(pyqCorrect, pyqAttempted),
    pyqAttempted, pyqCorrect,
    pyqByYear,
    mocks: mocks.length,
    mockAveragePercent: percents.length ? percents.reduce((s, v) => s + v, 0) / percents.length : null,
    mockAverageAccuracy: accuracies.length ? accuracies.reduce((s, v) => s + v, 0) / accuracies.length : null,
    bestMockPercent: percents.length ? Math.max(...percents) : null,
    revisions: revisions.length,
    revisedTopicCount: lastRevisionByTopic.size,
    revisionCoveragePercent: topics.length ? (lastRevisionByTopic.size / topics.length) * 100 : 0,
    notRecentlyRevised,
    subjectProgress: subjects.map((subject) => {
      const own = topics.filter((t) => t.subjectId === subject.id);
      return { subject, percent: subjectProgressPercent(own, rule), topicCount: own.length };
    }),
    recentMocks: [...mocks].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
  };
}

export function catalogForPaper(paper: string): { code: string; name: string; subjects: readonly string[] } | null {
  const key = paper.trim().toUpperCase();
  return GATE_PAPER_CATALOG.find((c) => c.code === key) ?? null;
}
export function topicStatusAtLeastLearning(status: GateTopic['status']): boolean { return status !== 'not-started'; }
export function fmtPct(v: number | null, decimals = 1): string { return v === null ? '—' : `${v.toFixed(decimals)}%`; }

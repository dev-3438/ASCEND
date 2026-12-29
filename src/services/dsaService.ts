import type { ContestInput, DsaContest, DsaDifficulty, DsaPracticeSession, DsaProblem, DsaProblemStatus, ProblemInput, SessionInput } from '@/types/dsa';
import { isValidDateKey, parseOptionalNumber, type FieldErrors } from '@/services/academicValidation';
import { addDaysToKey, dateKeyFromISO, toDateKey } from '@/utils/dates';

export { isValidDateKey, parseOptionalNumber };
export type { FieldErrors };

const DIFFICULTIES: readonly string[] = ['easy', 'medium', 'hard'];
const STATUSES: readonly string[] = ['attempted', 'solved', 'revisited', 'unsolved'];

export function isSolvedProblem(p: DsaProblem): boolean {
  return p.status === 'solved' || p.status === 'revisited';
}

function intField(errors: FieldErrors, key: string, text: string, label: string, required: boolean): number | null {
  const trimmed = text.trim();
  if (trimmed === '') { if (required) errors[key] = `${label} is required.`; return null; }
  const v = Number(trimmed);
  if (!Number.isFinite(v) || v < 0 || !Number.isInteger(v)) { errors[key] = `${label} must be a whole number of 0 or more.`; return null; }
  return v;
}

export function validateUrlField(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === '') return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'URL must start with http:// or https://.';
    return null;
  } catch { return 'Enter a valid URL (including https://) or leave it empty.'; }
}

export function validateProblemInput(input: ProblemInput): FieldErrors {
  const e: FieldErrors = {};
  if (input.title.trim() === '') e.title = 'Problem title is required.';
  if (input.platform.trim() === '') e.platform = 'Platform is required (choose Other and type a custom platform).';
  if (!DIFFICULTIES.includes(input.difficulty)) e.difficulty = 'Choose a difficulty.';
  if (!STATUSES.includes(input.status)) e.status = 'Choose a status.';
  if (input.topic.trim() === '') e.topic = 'Topic is required (Other + your own topic works).';
  const urlErr = validateUrlField(input.url);
  if (urlErr) e.url = urlErr;
  if (input.dateSolved.trim() !== '' && !isValidDateKey(input.dateSolved)) e.dateSolved = 'Use YYYY-MM-DD format.';
  intField(e, 'attempts', input.attempts, 'Attempts', false);
  const mins = parseOptionalNumber(input.timeTakenMinutes);
  if (input.timeTakenMinutes.trim() !== '' && (mins === null || mins < 0)) e.timeTakenMinutes = 'Time taken cannot be negative.';
  return e;
}

export function validateContestInput(input: ContestInput): FieldErrors {
  const e: FieldErrors = {};
  if (input.name.trim() === '') e.name = 'Contest name is required.';
  if (input.platform.trim() === '') e.platform = 'Platform is required.';
  if (input.date.trim() === '' || !isValidDateKey(input.date)) e.date = 'Use YYYY-MM-DD format.';
  const attempted = intField(e, 'problemsAttempted', input.problemsAttempted, 'Problems attempted', true);
  const solved = intField(e, 'problemsSolved', input.problemsSolved, 'Problems solved', true);
  if (attempted !== null && solved !== null && solved > attempted) e.problemsSolved = 'Problems solved cannot exceed problems attempted.';
  const rank = parseOptionalNumber(input.rank);
  if (input.rank.trim() !== '' && (rank === null || rank < 1 || !Number.isInteger(rank))) e.rank = 'Rank must be a positive whole number.';
  for (const [key, label] of [['ratingBefore', 'Rating before'], ['ratingAfter', 'Rating after']] as const) {
    const v = parseOptionalNumber(input[key]);
    if (input[key].trim() !== '' && (v === null || v < 0)) e[key] = `${label} cannot be negative.`;
  }
  return e;
}

export function validateSessionInput(input: SessionInput): FieldErrors {
  const e: FieldErrors = {};
  if (input.date.trim() === '' || !isValidDateKey(input.date)) e.date = 'Use YYYY-MM-DD format.';
  const mins = parseOptionalNumber(input.durationMinutes);
  if (mins === null || mins <= 0) e.durationMinutes = 'Duration must be greater than 0 minutes.';
  const attempted = intField(e, 'problemsAttempted', input.problemsAttempted, 'Problems attempted', true);
  const solved = intField(e, 'problemsSolved', input.problemsSolved, 'Problems solved', true);
  if (attempted !== null && solved !== null && solved > attempted) e.problemsSolved = 'Problems solved cannot exceed problems attempted.';
  return e;
}

export function contestRatingChange(c: DsaContest): number | null {
  if (c.ratingBefore === null || c.ratingAfter === null) return null;
  return c.ratingAfter - c.ratingBefore;
}

function normalizeKey(s: string): string { return s.trim().toLowerCase().replace(/\s+/g, ' '); }

export function findDuplicateProblem(
  problems: readonly DsaProblem[],
  candidate: { title: string; platform: string; url: string | null },
  excludeId?: string,
): DsaProblem | null {
  const titleKey = normalizeKey(candidate.title);
  const platformKey = normalizeKey(candidate.platform);
  const urlKey = candidate.url ? normalizeKey(candidate.url) : '';
  return problems.find((p) => {
    if (excludeId && p.id === excludeId) return false;
    if (urlKey && p.url && normalizeKey(p.url) === urlKey) return true;
    return normalizeKey(p.title) === titleKey && normalizeKey(p.platform) === platformKey;
  }) ?? null;
}

export interface CountEntry { label: string; count: number }

export function countBy(problems: readonly DsaProblem[], key: (p: DsaProblem) => string): CountEntry[] {
  const map = new Map<string, number>();
  for (const p of problems) { const k = key(p); map.set(k, (map.get(k) ?? 0) + 1); }
  return [...map.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export interface StreakInfo { currentStreak: number; longestStreak: number }

export function computeStreaks(dateKeys: readonly string[], todayKey: string): StreakInfo {
  const unique = [...new Set(dateKeys.filter((d) => isValidDateKey(d)))].sort();
  if (unique.length === 0) return { currentStreak: 0, longestStreak: 0 };
  let longest = 1; let run = 1;
  for (let i = 1; i < unique.length; i++) {
    const prev = unique[i - 1]; const cur = unique[i];
    if (prev && cur && addDaysToKey(prev, 1) === cur) { run += 1; longest = Math.max(longest, run); }
    else run = 1;
  }
  let current = 0;
  const last = unique[unique.length - 1];
  if (last === todayKey || (last && addDaysToKey(todayKey, -1) === last)) {
    current = 1; let cursorKey = last;
    const set = new Set(unique);
    while (set.has(addDaysToKey(cursorKey, -1))) { cursorKey = addDaysToKey(cursorKey, -1); current += 1; }
  }
  return { currentStreak: current, longestStreak: longest };
}

export function activityDateKeys(problems: readonly DsaProblem[], sessions: readonly DsaPracticeSession[]): string[] {
  const keys: string[] = [];
  for (const p of problems) if (p.dateSolved) keys.push(p.dateSolved);
  for (const s of sessions) keys.push(s.date);
  return keys;
}

export function monthlySolved(problems: readonly DsaProblem[], reference: Date = new Date(), months = 6): CountEntry[] {
  const buckets: CountEntry[] = [];
  const year0 = reference.getFullYear(); const month0 = reference.getMonth();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(year0, month0 - i, 1);
    const label = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const count = problems.filter((p) => isSolvedProblem(p) && p.dateSolved?.startsWith(label)).length;
    buckets.push({ label, count });
  }
  return buckets;
}

export function lastNDaysActivity(problems: readonly DsaProblem[], sessions: readonly DsaPracticeSession[], n = 7, reference: Date = new Date()): CountEntry[] {
  const today = toDateKey(reference);
  const keys = activityDateKeys(problems, sessions);
  const out: CountEntry[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const key = addDaysToKey(today, -i);
    out.push({ label: key.slice(5), count: keys.filter((k) => k === key).length });
  }
  return out;
}

export interface DsaSummary {
  totalProblems: number; solved: number; attemptedOnly: number; unsolved: number; revisited: number;
  byDifficultySolved: Record<DsaDifficulty, number>;
  byDifficultyTotal: Record<DsaDifficulty, number>;
  byTopicSolved: CountEntry[]; byTopicTotal: CountEntry[];
  byPlatformSolved: CountEntry[];
  totalSessions: number; totalSessionMinutes: number; sessionProblemsAttempted: number; sessionProblemsSolved: number;
  totalContests: number; contestProblemsSolved: number;
  currentStreak: number; longestStreak: number;
  monthly: CountEntry[]; last7Days: CountEntry[];
  recentSolved: DsaProblem[];
}

export function getDsaSummary(problems: readonly DsaProblem[], contests: readonly DsaContest[], sessions: readonly DsaPracticeSession[], reference: Date = new Date()): DsaSummary {
  const solvedList = problems.filter(isSolvedProblem);
  const byDifficultySolved: Record<DsaDifficulty, number> = { easy: 0, medium: 0, hard: 0 };
  const byDifficultyTotal: Record<DsaDifficulty, number> = { easy: 0, medium: 0, hard: 0 };
  for (const p of problems) {
    byDifficultyTotal[p.difficulty] += 1;
    if (isSolvedProblem(p)) byDifficultySolved[p.difficulty] += 1;
  }
  const streaks = computeStreaks(activityDateKeys(problems, sessions), toDateKey(reference));
  const recentSolved = [...solvedList].sort((a, b) => (b.dateSolved ?? b.updatedAt).localeCompare(a.dateSolved ?? a.updatedAt)).slice(0, 8);
  return {
    totalProblems: problems.length,
    solved: solvedList.length,
    attemptedOnly: problems.filter((p) => p.status === 'attempted').length,
    unsolved: problems.filter((p) => p.status === 'unsolved').length,
    revisited: problems.filter((p) => p.status === 'revisited').length,
    byDifficultySolved, byDifficultyTotal,
    byTopicSolved: countBy(solvedList, (p) => p.topic),
    byTopicTotal: countBy(problems, (p) => p.topic),
    byPlatformSolved: countBy(solvedList, (p) => p.platform),
    totalSessions: sessions.length,
    totalSessionMinutes: sessions.reduce((s, x) => s + x.durationMinutes, 0),
    sessionProblemsAttempted: sessions.reduce((s, x) => s + x.problemsAttempted, 0),
    sessionProblemsSolved: sessions.reduce((s, x) => s + x.problemsSolved, 0),
    totalContests: contests.length,
    contestProblemsSolved: contests.reduce((s, x) => s + x.problemsSolved, 0),
    currentStreak: streaks.currentStreak, longestStreak: streaks.longestStreak,
    monthly: monthlySolved(problems, reference), last7Days: lastNDaysActivity(problems, sessions, 7, reference),
    recentSolved,
  };
}

export function dateKeyToday(): string { return toDateKey(new Date()); }
export function isoToDateKey(iso: string): string | null { return dateKeyFromISO(iso); }

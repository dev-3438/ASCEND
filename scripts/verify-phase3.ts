/**
 * Phase 3 verification: Academics, DSA, GATE, Achievements + cross-module.
 * Pure service tests (no RN runtime). Run: npm run test:phase3
 */
import { applyAward, applyReversal, calculateLevel, type ProgressionLedgerState } from '../src/services/progressionService';
import type { Player } from '../src/types/player';
import type { AcademicSubject, AcademicTerm, GradingScheme } from '../src/types/academic';
import { PRESET_GRADING_SCHEMES } from '../src/constants/gradingSchemes';
import {
  buildTermResultSnapshot, computeCGPA, computeTermCalculation, convertCgpaToPercentage,
  getSubjectCalculation, roundTo,
} from '../src/services/academicGradingService';
import { getAcademicsSummary, getEffectiveTermCalculation } from '../src/services/academicSelectors';
import { validateAssessmentComponent, validateGradingScheme } from '../src/services/academicValidation';
import { deserializeAcademicsSnapshot, serializeAcademicsSnapshot } from '../src/services/academicPersistence';
import { subjectAddedActivityId } from '../src/constants/academicRewards';
import {
  computeStreaks, contestRatingChange, findDuplicateProblem, getDsaSummary, monthlySolved,
  validateContestInput, validateProblemInput,
} from '../src/services/dsaService';
import { MAX_REVISION_REWARDS_PER_PROBLEM, problemRevisionActivityId, problemSolvedActivityId } from '../src/constants/dsa';
import { deserializeDsaSnapshot, serializeDsaSnapshot } from '../src/services/dsaPersistence';
import type { DsaProblem } from '../src/types/dsa';
import {
  calcAccuracy, fmtPct, getGateSummary, mockPercentage, subjectProgressPercent,
  topicCompletionWeight, validateGateDppInput, validateGateMockInput,
} from '../src/services/gateService';
import { catalogForPaper } from '../src/services/gateService';
import { GATE_XP_REWARDS, lectureCompletedActivityId } from '../src/constants/gate';
import { deserializeGateSnapshot, serializeGateSnapshot } from '../src/services/gatePersistence';
import type { GateTopic } from '../src/types/gate';
import { filterAchievements, getAchievementsSummary, validateAchievementInput } from '../src/services/achievementsService';
import { ACHIEVEMENT_XP_BY_KIND, achievementActivityId, rewardKindForCategory } from '../src/constants/achievements';
import { deserializeAchievementsSnapshot, serializeAchievementsSnapshot } from '../src/services/achievementsPersistence';
import type { AchievementRecord } from '../src/types/achievements';
import { getRealPathStats } from '../src/services/dashboardSelectors';
import { buildUnifiedActivity } from '../src/services/unifiedActivity';

let passed = 0; let failed = 0;
function check(name: string, fn: () => void): void {
  try { fn(); passed += 1; console.log(`  PASS  ${name}`); }
  catch (e) { failed += 1; console.log(`  FAIL  ${name}\n        ${e instanceof Error ? e.message : String(e)}`); }
}
function eq<T>(a: T, b: T, label: string): void { if (a !== b) throw new Error(`${label}: expected ${String(b)}, got ${String(a)}`); }
function ok(v: boolean, label: string): void { if (!v) throw new Error(`${label}: expected true`); }
function approx(a: number | null, b: number, label: string): void {
  if (a === null || Math.abs(a - b) > 0.0001) throw new Error(`${label}: expected ~${b}, got ${String(a)}`);
}

function makePlayer(disabledDsa = false): Player {
  return {
    id: 'p1', username: 't', avatarId: 'astra-01', createdAt: '2026-01-01T00:00:00.000Z', educationLevel: 'undergraduate',
    globalXP: 0,
    paths: {
      academics: { enabled: true, totalXP: 0 },
      dsa: { enabled: !disabledDsa, totalXP: 0 },
      gate: { enabled: true, totalXP: 0 },
      achievements: { enabled: true, totalXP: 0 },
    },
    statistics: { totalActivities: 0, totalAchievements: 0, currentStreak: 0, longestStreak: 0, lastActiveAt: null },
  };
}
const ledger = (player: Player = makePlayer()): ProgressionLedgerState => ({ player, transactions: [] });

const scheme = PRESET_GRADING_SCHEMES[0] as GradingScheme;
const pctScheme = PRESET_GRADING_SCHEMES[1] as GradingScheme;

function subj(id: string, termId: string, code: string, credits: number, obtained: number | null, max = 100, extra: Partial<AcademicSubject> = {}): AcademicSubject {
  return {
    id, playerId: 'p1', termId, name: code, code, type: 'theory', credits, status: 'ongoing',
    assessments: [{ id: `${id}-a`, name: 'External', kind: 'external', maxMarks: max, obtainedMarks: obtained, weightage: null, date: null, status: obtained === null ? 'not-entered' : 'entered' }],
    notes: '', isRepeatAttempt: false, marksFinalized: false,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', ...extra,
  };
}
function term(id: string, n: number, status: AcademicTerm['status'] = 'ongoing'): AcademicTerm {
  return { id, playerId: 'p1', name: `Semester ${n}`, academicYearLabel: '2026-27', termNumber: n, startDate: null, endDate: null, status, resultSnapshot: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
}

/* ---------------- Academics ---------------- */
console.log('\n[Academics] Grading engine');
check('percentage + grade mapping: 85% → A+ (9 pts), 72% → A (8 pts)', () => {
  eq(getSubjectCalculation(subj('s1', 't1', 'CS1', 4, 85), scheme).grade, 'A+', '85 grade');
  eq(getSubjectCalculation(subj('s1', 't1', 'CS1', 4, 85), scheme).gradePoints, 9, '85 pts');
  eq(getSubjectCalculation(subj('s2', 't1', 'CS2', 2, 72), scheme).grade, 'A', '72 grade');
});
check('SGPA credit-weighted: (4×9 + 2×8)/6 = 8.67', () => {
  const c = computeTermCalculation(term('t1', 1), [subj('s1', 't1', 'CS1', 4, 85), subj('s2', 't1', 'CS2', 2, 72)], scheme);
  eq(c.sgpa, 8.67, 'sgpa');
  eq(c.creditsEarned, 6, 'credits earned');
});
check('CGPA is credit-weighted, NOT simple SGPA average: 9.00 not 9.33', () => {
  const entries = [
    { term: term('t1', 1), subjects: [subj('s1', 't1', 'CS1', 4, 85), subj('s2', 't1', 'CS2', 2, 72)] },
    { term: term('t2', 2), subjects: [subj('s3', 't2', 'CS3', 2, 95)] },
  ];
  const cgpa = computeCGPA(entries, scheme);
  eq(cgpa.cgpa, 9, 'cgpa');
  ok(cgpa.cgpa !== 9.33, 'not simple average');
});
check('incomplete marks are excluded, never zero', () => {
  const s = subj('s1', 't1', 'CS1', 4, null);
  const calc = getSubjectCalculation(s, scheme);
  eq(calc.percentage, null, 'percentage null');
  eq(calc.complete, false, 'not complete');
  const tc = computeTermCalculation(term('t1', 1), [s, subj('s2', 't1', 'CS2', 2, 72)], scheme);
  ok(tc.excluded.some((e) => e.reason === 'incomplete-marks'), 'excluded incomplete');
  eq(tc.sgpa, 8, 'sgpa from complete only');
});
check('invalid marks (obtained>max) excluded + validation error', () => {
  const bad = subj('s1', 't1', 'CS1', 4, 120);
  ok(validateAssessmentComponent(bad.assessments[0]).length > 0, 'validation flags');
  const tc = computeTermCalculation(term('t1', 1), [bad], scheme);
  ok(tc.excluded.some((e) => e.reason === 'invalid-marks'), 'excluded invalid');
});
check('failed subjects: included by default preset, excluded when scheme says so', () => {
  const failedSubj = subj('sf', 't1', 'CSF', 4, 30); // F, 0 pts
  const withPass = [failedSubj, subj('s2', 't1', 'CS2', 2, 72)];
  const def = computeTermCalculation(term('t1', 1), withPass, scheme);
  eq(def.sgpa, 2.67, 'failed included: (4×0+2×8)/6=2.67');
  const strict: GradingScheme = { ...scheme, rules: { ...scheme.rules, includeFailed: false } };
  const excl = computeTermCalculation(term('t1', 1), withPass, strict);
  eq(excl.sgpa, 8, 'failed excluded');
  ok(excl.excluded.some((e) => e.reason === 'failed-excluded'), 'reason');
});
check('non-credit + withdrawn excluded by default rules', () => {
  const nc = computeTermCalculation(term('t1', 1), [subj('sn', 't1', 'NC', 0, 100), subj('s2', 't1', 'CS2', 2, 72)], scheme);
  ok(nc.excluded.some((e) => e.reason === 'non-credit'), 'non-credit excluded');
  const wd = computeTermCalculation(term('t1', 1), [subj('sw', 't1', 'WD', 4, 90, 100, { status: 'withdrawn' }), subj('s2', 't1', 'CS2', 2, 72)], scheme);
  ok(wd.excluded.some((e) => e.reason === 'withdrawn'), 'withdrawn excluded');
});
check('repeated subjects use latest-only policy by default', () => {
  const entries = [
    { term: term('t1', 1), subjects: [subj('s1', 't1', 'CS101', 4, 45)] },
    { term: term('t2', 2), subjects: [subj('s1r', 't2', 'CS101', 4, 85, 100, { isRepeatAttempt: true })] },
  ];
  const cgpa = computeCGPA(entries, scheme);
  eq(cgpa.cgpa, 9, 'latest attempt only (A+ a 9)');
  eq(cgpa.includedSubjectIds.length, 1, 'one included');
});
check('rounding modes: half-up / truncate / ceiling', () => {
  eq(roundTo(8.666, 2, 'half-up'), 8.67, 'half-up');
  eq(roundTo(8.666, 2, 'truncate'), 8.66, 'truncate');
  eq(roundTo(8.661, 2, 'ceiling'), 8.67, 'ceiling');
});
check('custom percentage scheme: SGPA null, aggregate % computed', () => {
  const c = computeTermCalculation(term('t1', 1), [subj('s1', 't1', 'A', 4, 80), subj('s2', 't1', 'B', 4, 60)], pctScheme);
  eq(c.sgpa, null, 'sgpa null for % scheme');
  eq(c.percentage, 70, 'aggregate 70%');
});
check('CGPA→percentage uses scheme multiplier only (no assumed 9.5)', () => {
  eq(convertCgpaToPercentage(9, scheme), 85.5, 'preset ×9.5 defined');
  const none: GradingScheme = { ...scheme, cgpaToPercentageMultiplier: null };
  eq(convertCgpaToPercentage(9, none), null, 'null when undefined');
});
check('finalized snapshot does not silently change; effective calc prefers snapshot', () => {
  const t = term('t1', 1, 'completed');
  const before = [subj('s1', 't1', 'CS1', 4, 85)];
  const snap = buildTermResultSnapshot(t, computeTermCalculation(t, before, scheme), scheme.id, '2026-12-01T00:00:00.000Z');
  eq(snap.sgpa, 9, 'snapshot sgpa');
  const after = [subj('s1', 't1', 'CS1', 4, 45)]; // live marks changed to C (5 pts)
  const tSnap: AcademicTerm = { ...t, resultSnapshot: snap };
  const eff = getEffectiveTermCalculation(tSnap, after, scheme);
  eq(eff.sgpa, 9, 'snapshot preserved');
  eq(eff.resultStatus, 'final', 'final');
});
check('scheme validation requires a 0% band', () => {
  const bad: GradingScheme = { ...scheme, bands: scheme.bands.filter((b) => b.minPercentage > 0) };
  ok(validateGradingScheme(bad).some((e) => e.includes('0%')), 'flags missing 0 band');
});
check('academics persistence round-trip + corrupt handling', () => {
  const raw = serializeAcademicsSnapshot({ profile: null, terms: [term('t1', 1)], subjects: [subj('s1', 't1', 'CS1', 4, 85)], schemes: [scheme], activeSchemeId: scheme.id, history: [] });
  const back = deserializeAcademicsSnapshot(raw);
  ok(back !== null && back.terms.length === 1 && back.subjects[0].code === 'CS1', 'round trip');
  eq(deserializeAcademicsSnapshot('{bad json'), null, 'corrupt → null');
  eq(deserializeAcademicsSnapshot(JSON.stringify({ version: 99 })), null, 'wrong version → null');
});
check('academics summary aggregates real records', () => {
  const sum = getAcademicsSummary({
    profile: null, terms: [term('t1', 1)], subjects: [subj('s1', 't1', 'CS1', 4, 85), subj('s2', 't1', 'CS2', 2, 72)],
    schemes: [scheme], activeSchemeId: scheme.id,
  });
  eq(sum.cgpa?.cgpa, 8.67, 'summary cgpa');
  eq(sum.strongestSubject?.subject.code, 'CS1', 'strongest');
});

/* ---------------- DSA ---------------- */
console.log('\n[DSA]');
function prob(id: string, title: string, difficulty: DsaProblem['difficulty'], status: DsaProblem['status'], topic = 'Arrays', platform = 'LeetCode', dateSolved: string | null = '2026-12-10'): DsaProblem {
  return { id, playerId: 'p1', title, platform, url: null, difficulty, topic, subtopic: '', dateSolved, timeTakenMinutes: null, notes: '', solutionReference: '', status, attempts: 1, revisionCount: 0, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z' };
}
check('solved vs attempted distinction + difficulty breakdown', () => {
  const sum = getDsaSummary([
    prob('1', 'A', 'easy', 'solved'), prob('2', 'B', 'medium', 'solved'),
    prob('3', 'C', 'hard', 'attempted', 'Graphs'), prob('4', 'D', 'hard', 'unsolved', 'Graphs'),
  ], [], []);
  eq(sum.solved, 2, 'solved');
  eq(sum.attemptedOnly, 1, 'attempted only');
  eq(sum.byDifficultySolved.hard, 0, 'hard solved 0');
  eq(sum.byTopicSolved[0].label, 'Arrays', 'top topic');
});
check('duplicate detection by title+platform and URL', () => {
  const list = [prob('1', 'Two Sum', 'easy', 'solved')];
  ok(findDuplicateProblem(list, { title: 'two sum', platform: 'LeetCode', url: null }) !== null, 'title dup');
  ok(findDuplicateProblem(list, { title: 'Other', platform: 'Codeforces', url: null }) === null, 'no dup');
  const withUrl = [{ ...prob('2', 'X', 'easy', 'solved'), url: 'https://example.com/p/1' }];
  ok(findDuplicateProblem(withUrl, { title: 'Y', platform: 'Other', url: 'https://example.com/p/1' }) !== null, 'url dup');
});
check('monthly solved buckets + streaks', () => {
  const monthly = monthlySolved([prob('1', 'A', 'easy', 'solved', 'Arrays', 'LeetCode', '2026-12-05'), prob('2', 'B', 'easy', 'attempted', 'Arrays', 'LeetCode', '2026-12-06')], new Date('2026-12-28T00:00:00Z'));
  eq(monthly[monthly.length - 1].count, 1, 'dec solved=1 (attempted excluded)');
  const streaks = computeStreaks(['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'], '2026-12-28');
  eq(streaks.currentStreak, 4, 'current 4');
  eq(streaks.longestStreak, 4, 'longest 4');
});
check('contest rating change only when both ratings supplied', () => {
  const base = { id: 'c1', playerId: 'p1', name: 'W', platform: 'Codeforces', date: '2026-12-01', problemsAttempted: 5, problemsSolved: 3, rank: null, notes: '', createdAt: '', updatedAt: '' };
  eq(contestRatingChange({ ...base, ratingBefore: 1200, ratingAfter: 1250 }), 50, 'change');
  eq(contestRatingChange({ ...base, ratingBefore: 1200, ratingAfter: null }), null, 'missing → null');
  ok(validateContestInput({ name: 'W', platform: 'CF', date: '2026-12-01', problemsAttempted: '3', problemsSolved: '5', rank: '', ratingBefore: '', ratingAfter: '', notes: '' }).problemsSolved !== undefined, 'solved>attempted flagged');
});
check('problem validation rejects bad URL, accepts custom platform/topic', () => {
  const bad = validateProblemInput({ title: 'X', platform: 'MyPlatform', url: 'notaurl', difficulty: 'easy', topic: 'MyTopic', subtopic: '', dateSolved: '', timeTakenMinutes: '', notes: '', solutionReference: '', status: 'solved', attempts: '1' });
  ok(bad.url !== undefined, 'bad url flagged');
  const good = validateProblemInput({ title: 'X', platform: 'MyPlatform', url: '', difficulty: 'easy', topic: 'MyTopic', subtopic: '', dateSolved: '2026-12-01', timeTakenMinutes: '30', notes: '', solutionReference: '', status: 'solved', attempts: '1' });
  ok(Object.keys(good).length === 0, 'custom platform/topic valid');
});
check('revision XP cap is configurable and bounded (3)', () => {
  eq(MAX_REVISION_REWARDS_PER_PROBLEM, 3, 'cap');
  ok(problemRevisionActivityId('p', 1) !== problemRevisionActivityId('p', 2), 'distinct per revision');
  ok(problemSolvedActivityId('p') !== problemRevisionActivityId('p', 1), 'solve ≠ revision');
});
check('DSA persistence round-trip', () => {
  const raw = serializeDsaSnapshot({ problems: [prob('1', 'A', 'easy', 'solved')], contests: [], sessions: [], history: [] });
  const back = deserializeDsaSnapshot(raw);
  ok(back !== null && back.problems.length === 1, 'round trip');
  eq(deserializeDsaSnapshot('nope'), null, 'corrupt → null');
});
check('large DSA dataset summary (550 problems)', () => {
  const many = Array.from({ length: 550 }, (_, i) => prob(`p${i}`, `P${i}`, i % 3 === 0 ? 'easy' : i % 3 === 1 ? 'medium' : 'hard', i % 2 === 0 ? 'solved' : 'attempted'));
  const sum = getDsaSummary(many, [], []);
  eq(sum.solved, 275, 'half solved');
  eq(sum.totalProblems, 550, 'total');
});

/* ---------------- GATE ---------------- */
console.log('\n[GATE]');
function gtopic(id: string, status: GateTopic['status'], subjectId = 'sub1'): GateTopic {
  return { id, playerId: 'p1', subjectId, name: id, description: '', priority: 'medium', status, estimatedHours: 2, actualHours: 1, notes: '', completionDate: null, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
}
check('accuracy never divides by zero', () => {
  eq(calcAccuracy(0, 0), null, '0/0 → null');
  eq(calcAccuracy(3, 4), 75, '3/4 → 75');
  eq(fmtPct(null), '—', 'fmt null');
});
check('syllabus rules: Learning never fully complete', () => {
  eq(topicCompletionWeight('learning', 'assessed-only'), 0, 'assessed-only learning 0');
  eq(topicCompletionWeight('learning', 'staged-credit'), 0.25, 'staged learning .25');
  eq(topicCompletionWeight('assessed', 'assessed-only'), 1, 'assessed 1');
  const topics = [gtopic('a', 'assessed'), gtopic('b', 'learning')];
  eq(subjectProgressPercent(topics, 'assessed-only'), 50, '50% assessed-only');
  approx(subjectProgressPercent(topics, 'staged-credit'), 62.5, '62.5% staged');
});
check('GATE summary: DPP/PYQ accuracy, mock %, revision coverage, stale topics', () => {
  const sum = getGateSummary({
    subjects: [{ id: 'sub1', playerId: 'p1', name: 'OS', code: '', paper: 'CS', description: '', createdAt: '', updatedAt: '' }],
    topics: [gtopic('t1', 'assessed'), gtopic('t2', 'learning'), gtopic('t3', 'not-started')],
    lectures: [{ status: 'completed', durationMinutes: 60 }],
    dpp: [{ id: 'd1', playerId: 'p1', subjectId: 'sub1', topicId: 't1', date: '2026-12-20', attempted: 10, correct: 7, incorrect: 3, unattempted: 0, notes: '', createdAt: '', updatedAt: '' }],
    pyq: [
      { id: 'y1', playerId: 'p1', year: 2023, subjectId: 'sub1', topicId: null, date: '2026-12-01', attempted: 20, correct: 10, incorrect: 10, difficulty: 'medium', notes: '', createdAt: '', updatedAt: '' },
      { id: 'y2', playerId: 'p1', year: 2024, subjectId: 'sub1', topicId: null, date: '2026-12-02', attempted: 10, correct: 9, incorrect: 1, difficulty: 'hard', notes: '', createdAt: '', updatedAt: '' },
    ],
    mocks: [{ id: 'm1', playerId: 'p1', name: 'Mock 1', date: '2026-12-10', totalMarks: 100, marksObtained: 55, attempted: 50, correct: 30, incorrect: 20, unattempted: 15, durationMinutes: 180, notes: '', createdAt: '', updatedAt: '' }],
    revisions: [
      { id: 'r1', playerId: 'p1', topicId: 't1', revisionNumber: 1, date: '2026-12-20', durationMinutes: 30, confidence: 4, notes: '', createdAt: '', updatedAt: '' },
    ],
    rule: 'assessed-only', todayKey: '2026-12-28',
  });
  eq(sum.dppAccuracy, 70, 'dpp accuracy');
  eq(sum.syllabusPercent, 33.33333333333333, 'syllabus 1/3');
  eq(sum.pyqByYear.length, 2, 'two PYQ years');
  approx(sum.mockAveragePercent, 55, 'mock avg %');
  eq(sum.revisionCoveragePercent, 33.33333333333333, 'coverage 1/3');
  ok(sum.notRecentlyRevised.some((t) => t.id === 't2'), 't2 stale (never revised)');
  ok(!sum.notRecentlyRevised.some((t) => t.id === 't3'), 'not-started excluded from stale');
  ok(!sum.notRecentlyRevised.some((t) => t.id === 't1'), 'recently revised excluded');
});
check('mock percentage + validation guards', () => {
  const m = { id: 'm', playerId: 'p', name: 'M', date: '2026-12-01', totalMarks: 200, marksObtained: 150, attempted: 60, correct: 0, incorrect: 0, unattempted: 5, durationMinutes: 0, notes: '', createdAt: '', updatedAt: '' };
  eq(mockPercentage(m), 75, '150/200');
  ok(validateGateMockInput({ name: 'M', date: '2026-12-01', totalMarks: '100', marksObtained: '120', attempted: '10', correct: '5', incorrect: '5', unattempted: '0', durationMinutes: '', notes: '' }).marksObtained !== undefined, 'obtained>total flagged');
  ok(validateGateDppInput({ subjectId: 's', topicId: '', date: '2026-12-01', attempted: '5', correct: '4', incorrect: '4', unattempted: '0', notes: '' }).correct !== undefined, 'correct+incorrect>attempted flagged');
});
check('paper catalogue is multi-paper, not CS-only', () => {
  ok(catalogForPaper('CS') !== null, 'CS exists');
  ok(catalogForPaper('EC') !== null, 'EC exists');
  ok(catalogForPaper('XX') === null, 'unknown → null (custom path still allowed in UI)');
  eq(GATE_XP_REWARDS.mockTest, 50, 'mock reward constant');
});
check('GATE persistence round-trip', () => {
  const raw = serializeGateSnapshot({ profile: null, subjects: [], topics: [gtopic('t1', 'learning')], lectures: [], dppSessions: [], pyqSessions: [], mocks: [], revisions: [], history: [] });
  const back = deserializeGateSnapshot(raw);
  ok(back !== null && back.topics.length === 1, 'round trip');
  eq(deserializeGateSnapshot('{"version":2}'), null, 'wrong version → null');
});

/* ---------------- Achievements ---------------- */
console.log('\n[Achievements]');
function ach(id: string, category: string, rarity: AchievementRecord['rarity'], date: string): AchievementRecord {
  return { id, playerId: 'p1', title: id, category, description: '', dateAchieved: date, organization: 'Org', issuingInstitution: '', evidenceType: 'none', evidenceReference: '', externalUrl: null, notes: '', verificationStatus: 'self-reported', rarity, rewardKind: 'achievement', xpRewardAmount: 30, createdAt: date, updatedAt: date };
}
check('category + rarity statistics + latest', () => {
  const sum = getAchievementsSummary([ach('A', 'Projects', 'rare', '2026-01-01'), ach('B', 'Projects', 'epic', '2026-06-01'), ach('C', 'Awards', 'rare', '2026-03-01')]);
  eq(sum.total, 3, 'total');
  eq(sum.byCategory[0].label, 'Projects', 'top category');
  eq(sum.latest?.id, 'B', 'latest by date');
});
check('filters by category / rarity / query', () => {
  const recs = [ach('Alpha Project', 'Projects', 'rare', '2026-01-01'), ach('Beta Award', 'Awards', 'common', '2026-02-01')];
  eq(filterAchievements(recs, { category: 'Projects' }).length, 1, 'category');
  eq(filterAchievements(recs, { rarity: 'rare' }).length, 1, 'rarity');
  eq(filterAchievements(recs, { query: 'beta' }).length, 1, 'query');
});
check('verified without evidence is rejected', () => {
  const base = { title: 'X', category: 'Projects', description: '', dateAchieved: '2026-01-01', organization: '', issuingInstitution: '', evidenceType: 'none' as const, evidenceReference: '', externalUrl: '', notes: '', rarity: 'rare' as const, rewardKind: 'project-milestone' as const };
  ok(validateAchievementInput({ ...base, verificationStatus: 'verified' }).verificationStatus !== undefined, 'verified needs evidence');
  ok(validateAchievementInput({ ...base, verificationStatus: 'self-reported' }).verificationStatus === undefined, 'self-reported ok');
});
check('reward kind mapping + XP constants', () => {
  eq(rewardKindForCategory('Internships'), 'internship', 'internship');
  eq(rewardKindForCategory('Competitions'), 'competition', 'competition');
  eq(rewardKindForCategory('Custom Thing'), 'achievement', 'custom → achievement');
  eq(ACHIEVEMENT_XP_BY_KIND['major-award'], 100, 'major award 100');
});
check('achievements persistence round-trip', () => {
  const raw = serializeAchievementsSnapshot({ records: [ach('A', 'Projects', 'rare', '2026-01-01')], history: [] });
  const back = deserializeAchievementsSnapshot(raw);
  ok(back !== null && back.records.length === 1, 'round trip');
});

/* ---------------- Cross-module XP ---------------- */
console.log('\n[Cross-module XP]');
check('duplicate activityId never double-awards; reversal restores XP', () => {
  const a1 = applyAward(ledger(), { activityId: subjectAddedActivityId('s1'), path: 'academics', amount: 5, activityTitle: 'Add subject' });
  ok(a1.ok, 'first award');
  if (!a1.ok) return;
  eq(a1.player.globalXP, 5, 'global 5');
  eq(a1.player.paths.academics.totalXP, 5, 'academics 5');
  const a2 = applyAward({ player: a1.player, transactions: a1.transactions }, { activityId: subjectAddedActivityId('s1'), path: 'academics', amount: 5, activityTitle: 'Add subject again' });
  ok(!a2.ok && a2.reason === 'duplicate-activity', 'duplicate blocked');
  const rev = applyReversal({ player: a1.player, transactions: a1.transactions }, a1.transaction.id);
  ok(rev.ok, 'reversal ok');
  if (!rev.ok) return;
  eq(rev.player.globalXP, 0, 'global back to 0');
  eq(rev.player.paths.academics.totalXP, 0, 'path back to 0');
});
check('independent path XP/levels; global derived from total XP only', () => {
  let st = ledger();
  const r1 = applyAward(st, { activityId: 'academics:x', path: 'academics', amount: 50, activityTitle: 'A' });
  ok(r1.ok, 'academics award'); if (!r1.ok) return;
  st = { player: r1.player, transactions: r1.transactions };
  const r2 = applyAward(st, { activityId: 'dsa:y', path: 'dsa', amount: 200, activityTitle: 'D' });
  ok(r2.ok, 'dsa award'); if (!r2.ok) return;
  eq(r2.player.globalXP, 250, 'global 250');
  eq(calculateLevel(r2.player.paths.academics.totalXP), 1, 'academics L1 (50 XP)');
  eq(calculateLevel(r2.player.paths.dsa.totalXP), 2, 'dsa L2 (200 XP)');
  eq(calculateLevel(r2.player.globalXP), 3, 'global L3 (250 XP) — not sum/average of path levels');
});
check('disabled path earns nothing (DSA)', () => {
  const r = applyAward(ledger(makePlayer(true)), { activityId: problemSolvedActivityId('p1'), path: 'dsa', amount: 10, activityTitle: 'Solve easy' });
  ok(!r.ok && r.reason === 'path-disabled', 'disabled blocked');
});
check('GATE lecture XP duplicate prevention', () => {
  const a1 = applyAward(ledger(), { activityId: lectureCompletedActivityId('l1'), path: 'gate', amount: GATE_XP_REWARDS.lectureCompleted, activityTitle: 'Lecture' });
  ok(a1.ok, 'first'); if (!a1.ok) return;
  const a2 = applyAward({ player: a1.player, transactions: a1.transactions }, { activityId: lectureCompletedActivityId('l1'), path: 'gate', amount: 15, activityTitle: 'Lecture again' });
  ok(!a2.ok, 'second blocked');
  eq(a1.player.paths.gate.totalXP, 15, 'gate XP 15 once');
});
check('achievement XP duplicate prevention', () => {
  const a1 = applyAward(ledger(), { activityId: achievementActivityId('a1'), path: 'achievements', amount: ACHIEVEMENT_XP_BY_KIND.competition, activityTitle: 'Add achievement' });
  ok(a1.ok, 'first'); if (!a1.ok) return;
  const a2 = applyAward({ player: a1.player, transactions: a1.transactions }, { activityId: achievementActivityId('a1'), path: 'achievements', amount: 75, activityTitle: 'Again' });
  ok(!a2.ok, 'second blocked');
});

/* ---------------- Dashboard + unified ---------------- */
console.log('\n[Dashboard & unified activity]');
check('real path stats for empty state are honest zeros', () => {
  const stats = getRealPathStats({
    academics: { profile: null, terms: [], subjects: [], schemes: [scheme], activeSchemeId: scheme.id },
    dsaProblems: [], dsaContests: [], dsaSessions: [],
    gateProfile: null, gateSubjects: [], gateTopics: [], gateLectures: [], gateDpp: [], gatePyq: [], gateMocks: [], gateRevisions: [],
    achievements: [], todayKey: '2026-12-28',
  });
  eq(stats.dsa.statValue, '0 solved', 'dsa zero');
  eq(stats.gate.statValue, 'No syllabus yet', 'gate empty');
  eq(stats.achievements.statValue, '0 recorded', 'achievements zero');
  eq(stats.academics.statValue, 'No records yet', 'academics empty');
});
check('real path stats reflect records', () => {
  const stats = getRealPathStats({
    academics: { profile: null, terms: [term('t1', 1)], subjects: [subj('s1', 't1', 'CS1', 4, 85)], schemes: [scheme], activeSchemeId: scheme.id },
    dsaProblems: [prob('1', 'A', 'easy', 'solved')], dsaContests: [], dsaSessions: [],
    gateProfile: null, gateSubjects: [], gateTopics: [gtopic('t1', 'assessed'), gtopic('t2', 'assessed')], gateLectures: [], gateDpp: [], gatePyq: [], gateMocks: [], gateRevisions: [],
    achievements: [ach('A', 'Projects', 'rare', '2026-01-01')], todayKey: '2026-12-28',
  });
  eq(stats.academics.statValue, '9', 'cgpa 9');
  eq(stats.dsa.statValue, '1 solved', 'dsa 1');
  eq(stats.gate.statValue, '100% complete', 'gate 100%');
  eq(stats.achievements.statValue, '1 recorded', 'ach 1');
});
check('unified activity merges ledger + domain, respects enabled filter, newest first', () => {
  const txs = [{ id: 'tx1', playerId: 'p1', activityId: 'x', activityTitle: 'Solve easy', path: 'dsa' as const, amount: 10, type: 'earned' as const, description: 'd', createdAt: '2026-12-02T00:00:00.000Z', status: 'posted' as const }];
  const all = buildUnifiedActivity({
    transactions: txs,
    academicsHistory: [{ id: 'h1', title: 'Subject added', description: 'd', createdAt: '2026-12-03T00:00:00.000Z' }],
    dsaHistory: [], gateHistory: [], achievementsHistory: [],
  });
  eq(all.length, 2, 'merged 2');
  eq(all[0].kind, 'domain', 'newest domain first');
  const filtered = buildUnifiedActivity({ transactions: txs, academicsHistory: [{ id: 'h1', title: 'S', description: 'd', createdAt: '2026-12-03T00:00:00.000Z' }], dsaHistory: [], gateHistory: [], achievementsHistory: [], enabledPaths: ['dsa'] });
  eq(filtered.length, 1, 'only dsa when filtered');
});

console.log(`\nPhase 3 tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

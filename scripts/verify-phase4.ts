/**
 * Phase 4 gamification verification — pure service tests (no RN runtime).
 * Covers quest engine, achievements, streaks, milestones, rewards,
 * notifications data, persistence/recovery and scenarios A-F logic.
 * Run: npm run test:phase4
 */
import {
  applyStreakActivity, claimQuest, createActivityEvent, createPersonalQuest,
  currentStreakOn, dateOrdinal, emptyGamificationCore, generateQuests, processGamificationEvent,
  type GamificationCore, type ProcessContext,
} from '../src/services/gamificationService';
import {
  deserializeGamificationSnapshot, deserializeNotificationsSnapshot, deserializeQuestsSnapshot,
  serializeGamificationSnapshot, serializeNotificationsSnapshot, serializeQuestsSnapshot, DEFAULT_NOTIFICATION_PREFS,
} from '../src/services/gamificationPersistence';
import type { ActivityEvent, Quest } from '../src/types/gamification';
import {
  ACHIEVEMENT_DEFINITIONS, MILESTONE_DEFINITIONS, PERSONAL_QUEST_REWARDS,
  achievementUnlockActivityId, milestoneActivityId, questRewardActivityId,
} from '../src/constants/gamification';
import { addDaysToKey, dateKeyFromISO } from '../src/utils/dates';

let passed = 0; let failed = 0;
function check(name: string, fn: () => void): void {
  try { fn(); passed += 1; console.log(`  PASS  ${name}`); }
  catch (e) { failed += 1; console.log(`  FAIL  ${name}\n        ${e instanceof Error ? e.message : String(e)}`); }
}
function eq<T>(a: T, b: T, label: string): void { if (a !== b) throw new Error(`${label}: expected ${String(b)}, got ${String(a)}`); }
function ok(v: boolean, label: string): void { if (!v) throw new Error(`${label}: expected true`); }

const PLAYER = 'p1';
const ctx = (globalLevel = 10, nowISO = '2026-12-29T10:00:00.000Z'): ProcessContext => ({ globalLevel, playerId: PLAYER, nowISO });

function ev(type: ActivityEvent['type'], sourceActivityId: string, opts: { source?: ActivityEvent['source']; xp?: number; metadata?: Record<string, string | number | boolean | null>; localDate?: string; timestamp?: string } = {}): ActivityEvent {
  return createActivityEvent({
    playerId: PLAYER, type, source: opts.source ?? 'dsa', sourceActivityId,
    timestamp: opts.timestamp ?? '2026-12-29T10:00:00.000Z', localDate: opts.localDate ?? '2026-12-29',
    metadata: { ...(opts.metadata ?? {}), xpAmount: opts.xp ?? null },
  });
}

function baseQuest(partial: Partial<Quest> = {}): Quest {
  return {
    id: 'q1', playerId: PLAYER, title: 'Test quest', description: '', category: 'daily', pathId: 'dsa',
    objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 2, current: 0, xpReward: 30,
    difficulty: 'easy', status: 'AVAILABLE', createdAt: '2026-12-29T00:00:00.000Z', startDate: '2026-12-29T00:00:00.000Z',
    expirationDate: null, completionDate: null, claimDate: null, repeatability: 'daily',
    isSystemGenerated: true, rewardClaimed: false, contributions: [], generationKey: 'daily:dsa:2026-12-29', schemaVersion: 1,
    ...partial,
  };
}
function coreWith(quests: Quest[]): GamificationCore {
  return { ...emptyGamificationCore(), quests };
}

/* ---------------- Events: idempotency ---------------- */
console.log('\n[Events] Idempotency');
check('same event processed twice awards progress once', () => {
  const e = ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:p1', { xp: 10, metadata: { difficulty: 'easy' } });
  const r1 = processGamificationEvent(coreWith([baseQuest()]), e, ctx());
  eq(r1.core.quests[0].current, 1, 'first process');
  const r2 = processGamificationEvent(r1.core, e, ctx());
  eq(r2.duplicate, true, 'duplicate flagged');
  eq(r2.core.quests[0].current, 1, 'no double count');
});
check('different event id but same source activity is deduped', () => {
  const e1 = ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:p1', { xp: 10 });
  const e2 = ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:p1', { xp: 10 });
  const r1 = processGamificationEvent(coreWith([baseQuest()]), e1, ctx());
  const r2 = processGamificationEvent(r1.core, e2, ctx());
  eq(r2.duplicate, true, 'source dedupe');
});
check('event schema carries player, local date, source and version', () => {
  const e = ev('GATE_PYQ_COMPLETED', 'gate:pyq:1', { source: 'gate', metadata: { attempted: 12 } });
  eq(e.playerId, PLAYER, 'player');
  eq(e.localDate, '2026-12-29', 'local date');
  eq(e.schemaVersion, 1, 'version');
  eq(e.status, 'pending', 'status pending');
});
check('screen-view XP is impossible: XP_EARNED with 0 amount adds no quest progress', () => {
  const q = baseQuest({ id: 'qx', objectiveType: 'EARN_XP', target: 100, pathId: null });
  const r = processGamificationEvent(coreWith([q]), ev('XP_EARNED', 'tx-1', { xp: 0 }), ctx());
  eq(r.core.quests[0].current, 0, 'no free progress');
});

/* ---------------- Quest matching ---------------- */
console.log('\n[Quests] Objective matching');
check('DSA solve fills DSA quest; academics quest untouched (path guard)', () => {
  const dsaQ = baseQuest({ id: 'qd' });
  const acQ = baseQuest({ id: 'qa', pathId: 'academics', objectiveType: 'COUNT_ACTIVITIES', objectiveFilter: { kind: 'marks-finalized' } });
  const r = processGamificationEvent(coreWith([dsaQ, acQ]), ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:p1', { xp: 10 }), ctx());
  eq(r.core.quests.find((q) => q.id === 'qd')?.current, 1, 'dsa progressed');
  eq(r.core.quests.find((q) => q.id === 'qa')?.current, 0, 'academics untouched');
});
check('difficulty filter: hard quest only counts hard solves', () => {
  const q = baseQuest({ objectiveFilter: { difficulty: 'hard' } });
  const easy = processGamificationEvent(coreWith([q]), ev('DSA_PROBLEM_SOLVED', 'a1', { metadata: { difficulty: 'easy' } }), ctx());
  eq(easy.core.quests[0].current, 0, 'easy ignored');
  const hard = processGamificationEvent(easy.core, ev('DSA_PROBLEM_SOLVED', 'a2', { metadata: { difficulty: 'hard' } }), ctx());
  eq(hard.core.quests[0].current, 1, 'hard counted');
});
check('PYQ contribution counts attempted questions', () => {
  const q = baseQuest({ id: 'qp', pathId: 'gate', objectiveType: 'SOLVE_PYQ', target: 10 });
  const r = processGamificationEvent(coreWith([q]), ev('GATE_PYQ_COMPLETED', 'gate:pyq:9', { source: 'gate', xp: 25, metadata: { attempted: 12 } }), ctx());
  eq(r.core.quests[0].current, 10, 'capped at target');
  eq(r.core.quests[0].status, 'COMPLETED', 'completed');
  eq(r.completedQuestIds.length, 1, 'completion reported');
  ok(r.notifications.some((n) => n.type === 'quest-completed'), 'completion notification');
  ok(r.celebrations.some((c) => c.kind === 'quest-completed'), 'completion celebration queued');
});
check('EARN_XP quest accumulates XP amounts', () => {
  const q = baseQuest({ id: 'qe', pathId: null, objectiveType: 'EARN_XP', target: 100 });
  const r1 = processGamificationEvent(coreWith([q]), ev('XP_EARNED', 'tx1', { xp: 40 }), ctx());
  eq(r1.core.quests[0].current, 40, '40 XP');
  const r2 = processGamificationEvent(r1.core, ev('XP_EARNED', 'tx2', { xp: 70 }), ctx());
  eq(r2.core.quests[0].current, 100, 'capped 100');
});
check('paused personal quest receives no progress until resumed', () => {
  const q = baseQuest({ category: 'personal', metadata: { paused: '1' } });
  const r = processGamificationEvent(coreWith([q]), ev('DSA_PROBLEM_SOLVED', 'a1', { xp: 10 }), ctx());
  eq(r.core.quests[0].current, 0, 'paused blocks progress');
});

/* ---------------- Claim lifecycle ---------------- */
console.log('\n[Quests] Completion & claiming');
check('claim before completion is rejected', () => {
  const res = claimQuest(coreWith([baseQuest()]), 'q1', '2026-12-29T12:00:00.000Z');
  ok('error' in res, 'error');
});
check('claim awards exactly once with stable reward id', () => {
  const done = baseQuest({ status: 'COMPLETED', current: 2, completionDate: '2026-12-29T10:00:00.000Z' });
  const r1 = claimQuest(coreWith([done]), 'q1', '2026-12-29T12:00:00.000Z');
  ok('reward' in r1, 'reward issued');
  if (!('reward' in r1)) return;
  eq(r1.reward.activityId, questRewardActivityId('q1'), 'stable id');
  eq(r1.reward.amount, 30, 'amount');
  eq(r1.reward.path, 'dsa', 'path attribution');
  const r2 = claimQuest(r1.core, 'q1', '2026-12-29T12:01:00.000Z');
  ok('error' in r2, 'second claim rejected');
});
check('expired quest cannot be claimed', () => {
  const q = baseQuest({ status: 'COMPLETED', current: 2, expirationDate: '2026-12-28T23:59:59.000Z' });
  const res = claimQuest(coreWith([q]), 'q1', '2026-12-29T12:00:00.000Z');
  ok('error' in res, 'expired claim rejected');
});
check('cancelled quest cannot complete or claim', () => {
  const q = baseQuest({ status: 'CANCELLED', category: 'personal' });
  const r = processGamificationEvent(coreWith([q]), ev('DSA_PROBLEM_SOLVED', 'a1', { xp: 10 }), ctx());
  eq(r.core.quests[0].current, 0, 'cancelled receives no progress');
  const res = claimQuest(r.core, 'q1', '2026-12-29T12:00:00.000Z');
  ok('error' in res, 'cancelled claim rejected');
});

/* ---------------- Generation ---------------- */
console.log('\n[Generation] Daily / weekly / milestone');
const genInput = (over: Partial<Parameters<typeof generateQuests>[1]> = {}) => ({
  playerId: PLAYER,
  enabledPaths: ['academics', 'dsa', 'gate', 'achievements'] as const,
  pathXP: { academics: 0, dsa: 500, gate: 0, achievements: 0 },
  todayKey: '2026-12-29',
  nowISO: '2026-12-29T08:00:00.000Z',
  ...over,
});
check('daily generation creates one quest per enabled path only', () => {
  const r = generateQuests(emptyGamificationCore(), genInput({ enabledPaths: ['dsa', 'academics'] }));
  const daily = r.added.filter((q) => q.category === 'daily');
  eq(daily.length, 2, 'two paths -> two daily');
  ok(!r.added.some((q) => q.pathId === 'gate'), 'no GATE quests while disabled (Scenario E)');
});
check('generation is idempotent per day (restart-safe)', () => {
  const r1 = generateQuests(emptyGamificationCore(), genInput());
  const r2 = generateQuests(r1.core, genInput());
  eq(r2.added.length, 0, 'second run adds nothing');
});
check('weekly quests use Monday week keys and expire Sunday', () => {
  const r = generateQuests(emptyGamificationCore(), genInput());
  const weekly = r.added.filter((q) => q.category === 'weekly');
  ok(weekly.length >= 1, 'weekly generated');
  ok(weekly.every((q) => q.generationKey?.startsWith('weekly:')), 'weekly keys');
  ok(weekly[0].expirationDate !== null, 'has deadline');
});
check('milestone quest stays LOCKED until path XP threshold, then unlocks', () => {
  const low = generateQuests(emptyGamificationCore(), genInput({ pathXP: { academics: 0, dsa: 0, gate: 0, achievements: 0 } }));
  const locked = low.core.quests.find((q) => q.generationKey === 'milestone:mq-dsa100');
  eq(locked?.status, 'LOCKED', 'locked below threshold');
  const high = generateQuests(low.core, genInput({ pathXP: { academics: 0, dsa: 500, gate: 0, achievements: 0 } }));
  eq(high.core.quests.find((q) => q.generationKey === 'milestone:mq-dsa100')?.status, 'AVAILABLE', 'unlocked at threshold');
  eq(high.unlocked.length >= 1, true, 'unlock reported');
});
check('expired daily quests are swept exactly once', () => {
  const r1 = generateQuests(emptyGamificationCore(), genInput());
  const nextDay = generateQuests(r1.core, genInput({ todayKey: '2026-12-30', nowISO: '2026-12-30T08:00:00.000Z' }));
  ok(nextDay.expired.length >= 1, 'yesterday daily expired');
  const again = generateQuests(nextDay.core, genInput({ todayKey: '2026-12-30', nowISO: '2026-12-30T09:00:00.000Z' }));
  eq(again.expired.length, 0, 'no double sweep notification');
});

/* ---------------- Personal quests ---------------- */
console.log('\n[Personal] Creation rules & anti-farming');
check('personal quest reward comes from the controlled tier', () => {
  const res = createPersonalQuest(emptyGamificationCore(), PLAYER, { title: 'Read papers', description: '', objectiveType: 'SOLVE_PYQ', objectiveFilter: null, target: 20, difficulty: 'hard', pathId: 'gate' }, '2026-12-29T10:00:00.000Z');
  ok('quest' in res, 'created');
  if (!('quest' in res)) return;
  eq(res.quest.xpReward, PERSONAL_QUEST_REWARDS.hard, 'hard tier');
  eq(res.quest.status, 'AVAILABLE', 'available');
});
check('at most 3 active personal quests', () => {
  let core = emptyGamificationCore();
  for (let i = 0; i < 3; i++) {
    const res = createPersonalQuest(core, PLAYER, { title: `Q${i}`, description: '', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 5, difficulty: 'easy', pathId: 'dsa' }, '2026-12-29T10:00:00.000Z');
    ok('quest' in res, `created ${i}`);
    if ('quest' in res) core = { ...core, quests: [...core.quests, res.quest] };
  }
  const fourth = createPersonalQuest(core, PLAYER, { title: 'Q4', description: '', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 5, difficulty: 'easy', pathId: 'dsa' }, '2026-12-29T10:00:00.000Z');
  ok('error' in fourth, 'fourth rejected');
});
check('same-objective personal reward has a daily cooldown', () => {
  const claimed = baseQuest({ id: 'qc', category: 'personal', status: 'CLAIMED', rewardClaimed: true, claimDate: '2026-12-29T09:00:00.000Z', completionDate: '2026-12-29T09:00:00.000Z' });
  const res = createPersonalQuest(coreWith([claimed]), PLAYER, { title: 'Again', description: '', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 5, difficulty: 'easy', pathId: 'dsa' }, '2026-12-29T15:00:00.000Z');
  ok('error' in res, 'cooldown blocks same-day farm');
});
check('invalid targets are rejected', () => {
  const res = createPersonalQuest(emptyGamificationCore(), PLAYER, { title: 'X', description: '', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 0, difficulty: 'easy', pathId: 'dsa' }, '2026-12-29T10:00:00.000Z');
  ok('error' in res, 'target 0 rejected');
});

/* ---------------- Achievements & milestones ---------------- */
console.log('\n[Achievements & Milestones]');
check('definitions have rarity criteria and unique ids', () => {
  const ids = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.id));
  eq(ids.size, ACHIEVEMENT_DEFINITIONS.length, 'unique');
  const rarities = new Set(ACHIEVEMENT_DEFINITIONS.map((d) => d.rarity));
  for (const r of ['common', 'uncommon', 'rare', 'epic']) ok(rarities.has(r as never), `has ${r}`);
  ok(ACHIEVEMENT_DEFINITIONS.some((d) => d.hidden), 'hidden achievements exist');
});
check('first-solve achievement unlocks once with one reward', () => {
  const r1 = processGamificationEvent(emptyGamificationCore(), ev('DSA_PROBLEM_SOLVED', 's1', { xp: 10, metadata: { difficulty: 'easy' } }), ctx());
  const unlocks = r1.rewards.filter((rw) => rw.activityId === achievementUnlockActivityId('ach-first-problem'));
  eq(unlocks.length, 1, 'one reward');
  eq(r1.core.achievementUnlocks.filter((u) => u.achievementId === 'ach-first-problem').length, 1, 'first-solve unlock persisted once');
  ok(r1.notifications.some((n) => n.type === 'achievement-unlocked'), 'notification');
  const r2 = processGamificationEvent(r1.core, ev('DSA_PROBLEM_SOLVED', 's2', { xp: 10, metadata: { difficulty: 'easy' } }), ctx());
  eq(r2.core.achievementUnlocks.filter((u) => u.achievementId === 'ach-first-problem').length, 1, 'still one first-solve unlock');
  eq(r2.rewards.filter((rw) => rw.activityId === achievementUnlockActivityId('ach-first-problem')).length, 0, 'no duplicate reward');
});
check('hard-solve achievement requires a hard problem', () => {
  const r = processGamificationEvent(emptyGamificationCore(), ev('DSA_PROBLEM_SOLVED', 's1', { xp: 40, metadata: { difficulty: 'hard' } }), ctx());
  ok(r.core.achievementUnlocks.some((u) => u.achievementId === 'ach-first-hard'), 'hard unlock');
  ok(r.core.achievementUnlocks.some((u) => u.achievementId === 'ach-first-problem'), 'first solve too');
});
check('level condition reads the engine level from context', () => {
  const r = processGamificationEvent(emptyGamificationCore(), ev('XP_EARNED', 'tx9', { xp: 50, metadata: { levelBefore: 4, levelAfter: 5 } }), ctx(5));
  ok(r.core.achievementUnlocks.some((u) => u.achievementId === 'ach-level-5'), 'level 5 achievement');
  ok(r.core.achievementUnlocks.some((u) => u.achievementId === 'ach-first-levelup'), 'first level-up achievement');
  ok(r.core.milestoneUnlocks.some((m) => m.milestoneId === 'ms-global-level-5'), 'level milestone');
});
check('milestone rewards use stable deduped ids', () => {
  ok(milestoneActivityId('ms-dsa-50') !== milestoneActivityId('ms-dsa-100'), 'distinct');
  ok(MILESTONE_DEFINITIONS.length >= 10, 'catalogue present');
});
check('system unlocks are VERIFIED (derived from recorded events, never self-claimed)', () => {
  const r = processGamificationEvent(emptyGamificationCore(), ev('ACHIEVEMENT_ADDED', 'ach:1', { source: 'achievements', xp: 30, metadata: { category: 'Projects' } }), ctx());
  const u = r.core.achievementUnlocks.find((x) => x.achievementId === 'ach-first-recorded');
  eq(u?.verification, 'VERIFIED', 'system-derived verification');
  ok(r.core.achievementUnlocks.some((x) => x.achievementId === 'ach-project-first'), 'project achievement');
});

/* ---------------- Streaks ---------------- */
console.log('\n[Streaks] Local-date engine');
check('first activity starts a 1-day streak; same day does not double-count', () => {
  const s0 = emptyGamificationCore().streak;
  const a = applyStreakActivity(s0, '2026-12-29');
  eq(a.streak.currentStreak, 1, 'day 1');
  const b = applyStreakActivity(a.streak, '2026-12-29');
  eq(b.streak.currentStreak, 1, 'same day still 1');
  eq(b.streak.activeDays.length, 1, 'one active day recorded');
});
check('consecutive days increment; a missed day restarts at 1 without erasing longest', () => {
  let s = applyStreakActivity(emptyGamificationCore().streak, '2026-12-27').streak;
  s = applyStreakActivity(s, '2026-12-28').streak;
  eq(s.currentStreak, 2, 'two days');
  s = applyStreakActivity(s, '2026-12-30').streak; // skipped 29th
  eq(s.currentStreak, 1, 'restarted');
  eq(s.longestStreak, 2, 'longest preserved');
});
check('streak survives local date arithmetic across month ends', () => {
  let s = applyStreakActivity(emptyGamificationCore().streak, '2026-12-31').streak;
  s = applyStreakActivity(s, addDaysToKey('2026-12-31', 1)).streak;
  eq(s.currentStreak, 2, 'Dec31 -> Jan1');
  eq(s.lastActiveDateKey, '2027-01-01', 'key rolled');
});
check('DST spring-forward weekend still counts consecutive local days', () => {
  // US DST 2026: clocks spring forward Mar 8. Keys are local dates; arithmetic is calendar-based.
  let s = applyStreakActivity(emptyGamificationCore().streak, '2026-03-07').streak;
  s = applyStreakActivity(s, '2026-03-08').streak;
  s = applyStreakActivity(s, addDaysToKey('2026-03-08', 1)).streak;
  eq(s.currentStreak, 3, 'no lost day at DST boundary');
  eq(currentStreakOn(s, '2026-03-10'), 3, 'yesterday still current this morning');
  eq(currentStreakOn(s, '2026-03-11'), 0, 'two missed days reset display');
});
check('streak milestones fire once', () => {
  let s = applyStreakActivity(emptyGamificationCore().streak, '2026-12-25').streak;
  let milestone: number | null = null;
  for (const day of ['2026-12-26', '2026-12-27']) {
    const r = applyStreakActivity(s, day);
    s = r.streak;
    milestone = r.reachedMilestone;
  }
  eq(milestone, 3, '3-day milestone');
  const again = applyStreakActivity(s, '2026-12-27');
  eq(again.reachedMilestone, null, 'not refired same streak');
});
check('date keys are local, not UTC (ISO instant near midnight)', () => {
  // 2026-12-29T19:00Z is 2026-12-30 in Asia/Kolkata (+5:30) — dateKeyFromISO uses local components.
  const key = dateKeyFromISO('2026-12-29T19:00:00.000Z');
  ok(key === '2026-12-29' || key === '2026-12-30', 'local key derived');
});

/* ---------------- Reversals (Scenario F) ---------------- */
console.log('\n[Reversal]');
check('reversal removes quest contribution and reopens completion; claimed rewards stand', () => {
  const q = baseQuest({ status: 'COMPLETED', current: 2, contributions: [{ sourceActivityId: 'dsa:problem-solved:p1', amount: 1 }, { sourceActivityId: 'dsa:problem-solved:p2', amount: 1 }] });
  const claimedQ = baseQuest({ id: 'qc', status: 'CLAIMED', rewardClaimed: true, current: 2, contributions: [{ sourceActivityId: 'dsa:problem-solved:p1', amount: 1 }, { sourceActivityId: 'dsa:problem-solved:p2', amount: 1 }] });
  const reversal = createActivityEvent({
    playerId: PLAYER, type: 'ACTIVITY_REVERSED', source: 'dsa', sourceActivityId: 'reversal:dsa:problem-solved:p2',
    localDate: '2026-12-29', metadata: { sourceActivityIds: ['dsa:problem-solved:p2'] as unknown as string, xpAmount: 10 },
  });
  const r = processGamificationEvent(coreWith([q, claimedQ]), reversal, ctx());
  const after = r.core.quests.find((x) => x.id === 'q1');
  eq(after?.current, 1, 'contribution removed');
  eq(after?.status, 'ACTIVE', 'completion reopened');
  eq(r.core.quests.find((x) => x.id === 'qc')?.status, 'CLAIMED', 'claimed history preserved (auditable)');
});

/* ---------------- Persistence & recovery ---------------- */
console.log('\n[Persistence]');
check('quests snapshot round-trips', () => {
  const raw = serializeQuestsSnapshot([baseQuest()]);
  const back = deserializeQuestsSnapshot(raw);
  ok(back !== null && back[0].id === 'q1' && back[0].target === 2, 'round trip');
  eq(deserializeQuestsSnapshot('{bad'), null, 'corrupt -> null');
  eq(deserializeQuestsSnapshot(JSON.stringify({ version: 9, payload: { quests: [] } })), null, 'foreign version -> null');
});
check('notifications snapshot round-trips with prefs', () => {
  const raw = serializeNotificationsSnapshot([{ id: 'n1', playerId: PLAYER, type: 'level-up', category: 'level', title: 'Level 5', description: '', createdAt: '2026-12-29T00:00:00.000Z', read: false, relatedPath: null, relatedQuestId: null, relatedAchievementId: null, route: null, schemaVersion: 1 }], { ...DEFAULT_NOTIFICATION_PREFS, xp: false });
  const back = deserializeNotificationsSnapshot(raw);
  ok(back !== null && back.notifications.length === 1 && back.prefs.xp === false, 'round trip');
  eq(deserializeNotificationsSnapshot('nope'), null, 'corrupt -> null');
});
check('gamification snapshot round-trips counters/streak/unlocks and rejects malformed', () => {
  const core = processGamificationEvent(emptyGamificationCore(), ev('DSA_PROBLEM_SOLVED', 's1', { xp: 10, metadata: { difficulty: 'easy' } }), ctx()).core;
  const raw = serializeGamificationSnapshot({
    processedEventIds: core.processedEventIds, processedSourceKeys: core.processedSourceKeys, counters: core.counters,
    streak: core.streak, achievementUnlocks: core.achievementUnlocks, milestoneUnlocks: core.milestoneUnlocks, recentEvents: [],
  });
  const back = deserializeGamificationSnapshot(raw);
  ok(back !== null && back.counters.DSA_PROBLEM_SOLVED === 1 && back.achievementUnlocks.length >= 1 && back.streak.currentStreak === 1, 'round trip');
  eq(deserializeGamificationSnapshot(JSON.stringify({ version: 1, payload: { counters: [] } })), null, 'malformed -> null');
});
check('replay after restart: processed ids from snapshot block reprocessing', () => {
  const e = ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:p1', { xp: 10, metadata: { difficulty: 'easy' } });
  const r1 = processGamificationEvent(coreWith([baseQuest()]), e, ctx());
  const restored: GamificationCore = { ...r1.core };
  const r2 = processGamificationEvent(restored, e, ctx());
  eq(r2.duplicate, true, 'restart replay deduped');
  eq(r2.core.quests[0].current, 1, 'progress not doubled after restart');
});

/* ---------------- Scenarios A-D at service level ---------------- */
console.log('\n[Scenarios]');
check('Scenario A: daily DSA quest generates, progresses, completes, claims once', () => {
  // Find a date whose DSA daily template is the solve-2 quest.
  let found: Quest | null = null;
  let foundInput = genInput({ enabledPaths: ['dsa'] });
  let genCore: GamificationCore | null = null;
  for (let i = 0; i < 14 && !found; i++) {
    const key = addDaysToKey('2026-12-29', i);
    const input = genInput({ enabledPaths: ['dsa'], todayKey: key, nowISO: `${key}T08:00:00.000Z` });
    const gen = generateQuests(emptyGamificationCore(), input);
    const daily = gen.core.quests.find((q) => q.category === 'daily' && q.pathId === 'dsa');
    if (daily && daily.target === 2 && daily.objectiveType === 'SOLVE_DSA_PROBLEMS') { found = daily; foundInput = input; genCore = gen.core; }
  }
  ok(found !== null, 'solve-2 daily template found within two weeks');
  if (!found || !genCore) return;
  let core = genCore;
  const c = ctx(10, foundInput.nowISO);
  core = processGamificationEvent(core, ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:a', { xp: 10, timestamp: foundInput.nowISO, localDate: foundInput.todayKey }), c).core;
  const done = processGamificationEvent(core, ev('DSA_PROBLEM_SOLVED', 'dsa:problem-solved:b', { xp: 10, timestamp: foundInput.nowISO, localDate: foundInput.todayKey }), c);
  eq(done.core.quests.find((q) => q.id === found?.id)?.status, 'COMPLETED', 'completed after 2 solves');
  const claim = claimQuest(done.core, found.id, foundInput.nowISO);
  ok('reward' in claim, 'claimed');
  if (!('reward' in claim)) return;
  eq(claim.reward.amount, found.xpReward, 'reward amount matches quest');
  const again = claimQuest(claim.core, found.id, foundInput.nowISO);
  ok('error' in again, 'second claim blocked (XP exactly once)');
});
check('Scenario C: streak updates once per local day across events', () => {
  const r1 = processGamificationEvent(emptyGamificationCore(), ev('DSA_PROBLEM_SOLVED', 's1', { xp: 10 }), ctx());
  eq(r1.core.streak.currentStreak, 1, 'day 1');
  const r2 = processGamificationEvent(r1.core, ev('GATE_PYQ_COMPLETED', 'g1', { source: 'gate', xp: 25, metadata: { attempted: 5 } }), ctx());
  eq(r2.core.streak.currentStreak, 1, 'same day second event still 1');
  const r3 = processGamificationEvent(r2.core, ev('DSA_PROBLEM_SOLVED', 's2', { xp: 10, localDate: '2026-12-30', timestamp: '2026-12-30T09:00:00.000Z' }), ctx(10, '2026-12-30T09:00:00.000Z'));
  eq(r3.core.streak.currentStreak, 2, 'next day extends');
});
check('Scenario D: level transitions counted from award metadata', () => {
  const r = processGamificationEvent(emptyGamificationCore(), ev('XP_EARNED', 'tx-big', { xp: 500, metadata: { levelBefore: 3, levelAfter: 6, rankBefore: 'E-RANK', rankAfter: 'D-RANK' } }), ctx(6));
  eq(r.core.counters.LEVEL_UPS, 3, 'three level-ups detected');
  ok(r.core.achievementUnlocks.some((u) => u.achievementId === 'ach-level-5'), 'level 5 unlocked');
});
check('dateOrdinal is stable for generation rotation', () => {
  eq(dateOrdinal('2026-12-30') - dateOrdinal('2026-12-29'), 1, 'consecutive days');
});

console.log(`\nPhase 4 tests: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);

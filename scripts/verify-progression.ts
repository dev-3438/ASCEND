/**
 * Phase 2 progression-engine verification (spec §15, checks 1–11).
 * Pure service tests — no React Native runtime required.
 * Run: npm run test:progression
 */
import {
  applyAward,
  applyReversal,
  calculateLevel,
  calculateRank,
  cumulativeXPForLevel,
  getLevelProgress,
  xpRequiredToAdvanceFromLevel,
  type ProgressionLedgerState,
} from '../src/services/progressionService';
import {
  deserializeProgressionSnapshot,
  serializeProgressionSnapshot,
} from '../src/services/persistence';
import { buildDemoSeedState } from '../src/services/seedService';
import {
  getGlobalProgress,
  getPathProgress,
  selectActivityHistory,
  toPathViewModel,
} from '../src/services/playerSelectors';
import { updateStreakOnActivity } from '../src/services/streakService';
import { ACTIVITY_CATALOG } from '../src/constants/rewards';
import { PATH_IDS, type PathId } from '../src/types/progression';
import type { Player } from '../src/types/player';
import { validateUsername } from '../src/utils/username';

let passed = 0;
let failed = 0;

function check(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name}\n        ${error instanceof Error ? error.message : String(error)}`);
  }
}

function assertEqual<T>(actual: T, expected: T, label: string): void {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${String(expected)}, got ${String(actual)}`);
  }
}

function assertTrue(value: boolean, label: string): void {
  if (!value) throw new Error(`${label}: expected true`);
}

function makePlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'test-player',
    username: 'test_player',
    avatarId: 'astra-01',
    createdAt: '2026-12-01T09:00:00.000Z',
    educationLevel: 'undergraduate',
    globalXP: 0,
    paths: {
      academics: { enabled: true, totalXP: 0 },
      dsa: { enabled: true, totalXP: 0 },
      gate: { enabled: true, totalXP: 0 },
      achievements: { enabled: true, totalXP: 0 },
    },
    statistics: {
      totalActivities: 0,
      totalAchievements: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActiveAt: null,
    },
    ...overrides,
  };
}

function stateWith(player: Player): ProgressionLedgerState {
  return { player, transactions: [] };
}

console.log('\n[1] New player starts at the configured initial XP/level');
check('totalXP 0 → Level 1, 0 current XP, 100 to next, E-RANK', () => {
  const progress = getLevelProgress(0);
  assertEqual(progress.level, 1, 'level');
  assertEqual(progress.currentLevelXP, 0, 'currentLevelXP');
  assertEqual(progress.remainingXP, 100, 'remainingXP');
  assertEqual(calculateRank(1).label, 'E-RANK', 'rank');
});

console.log('\n[Curve] Level-up costs and cumulative thresholds');
check('xpRequiredToAdvanceFromLevel: L1=100, L2=150, L5=300', () => {
  assertEqual(xpRequiredToAdvanceFromLevel(1), 100, 'L1');
  assertEqual(xpRequiredToAdvanceFromLevel(2), 150, 'L2');
  assertEqual(xpRequiredToAdvanceFromLevel(5), 300, 'L5');
});
// Costs: 100, 150, 200, 250, 300, 350, 400, 450, 500, 550 → cumulative below.
check('cumulativeXPForLevel: L1=0, L2=100, L5=700, L10=2700, L11=3250', () => {
  assertEqual(cumulativeXPForLevel(1), 0, 'L1');
  assertEqual(cumulativeXPForLevel(2), 100, 'L2');
  assertEqual(cumulativeXPForLevel(5), 700, 'L5');
  assertEqual(cumulativeXPForLevel(10), 2700, 'L10');
  assertEqual(cumulativeXPForLevel(11), 3250, 'L11');
});
check('calculateLevel boundaries: 99→1, 100→2, 2699→9, 2700→10', () => {
  assertEqual(calculateLevel(99), 1, '99');
  assertEqual(calculateLevel(100), 2, '100');
  assertEqual(calculateLevel(2699), 9, '2699');
  assertEqual(calculateLevel(2700), 10, '2700');
});

console.log('\n[2] XP increases correctly');
check('study session award adds exactly +10 to path, global and ledger', () => {
  const result = applyAward(stateWith(makePlayer()), { activityTemplateId: 'study-session' });
  assertTrue(result.ok, 'award ok');
  if (!result.ok) return;
  assertEqual(result.transaction.amount, 10, 'amount');
  assertEqual(result.player.paths.academics.totalXP, 10, 'academics XP');
  assertEqual(result.player.globalXP, 10, 'global XP');
  assertEqual(result.transactions.length, 1, 'ledger length');
});

console.log('\n[3] Level changes at the threshold');
check('90 XP + 20 XP award crosses into Level 2 (10/150)', () => {
  const player = makePlayer({
    globalXP: 90,
    paths: {
      academics: { enabled: true, totalXP: 90 },
      dsa: { enabled: true, totalXP: 0 },
      gate: { enabled: true, totalXP: 0 },
      achievements: { enabled: true, totalXP: 0 },
    },
  });
  const result = applyAward(stateWith(player), { activityTemplateId: 'academic-task' });
  assertTrue(result.ok, 'award ok');
  if (!result.ok) return;
  assertEqual(result.globalBefore.level, 1, 'before level');
  assertEqual(result.globalAfter.level, 2, 'after level');
  assertEqual(result.globalAfter.currentLevelXP, 10, 'currentLevelXP');
  assertEqual(result.globalAfter.remainingXP, 140, 'remainingXP');
});

console.log('\n[4] Rank changes at the relevant level');
check('calculateRank thresholds: 4→E, 5→D, 9→D, 10→C, 40→S', () => {
  assertEqual(calculateRank(4).tier, 'E', 'L4');
  assertEqual(calculateRank(5).tier, 'D', 'L5');
  assertEqual(calculateRank(9).tier, 'D', 'L9');
  assertEqual(calculateRank(10).tier, 'C', 'L10');
  assertEqual(calculateRank(40).tier, 'S', 'L40');
  assertEqual(calculateRank(9).nextTier, 'C', 'next after D');
  assertEqual(calculateRank(40).levelsToNextRank, null, 'S is top');
});
check('award crossing Level 10 flips rank D→C', () => {
  const player = makePlayer({ globalXP: 2690 });
  const result = applyAward(stateWith(player), {
    activityId: 'rank-test-1',
    path: 'gate',
    amount: 10,
    createdAt: '2026-12-29T10:00:00.000Z',
  });
  assertTrue(result.ok, 'award ok');
  if (!result.ok) return;
  assertEqual(result.rankBefore.tier, 'D', 'before rank');
  assertEqual(result.rankAfter.tier, 'C', 'after rank');
  assertEqual(result.globalAfter.level, 10, 'after level');
});

console.log('\n[5]+[6] Path XP is independent; global XP follows valid awards');
check('DSA award moves DSA + global only; other paths untouched', () => {
  const player = makePlayer({
    globalXP: 1000,
    paths: {
      academics: { enabled: true, totalXP: 400 },
      dsa: { enabled: true, totalXP: 500 },
      gate: { enabled: true, totalXP: 100 },
      achievements: { enabled: true, totalXP: 0 },
    },
  });
  const result = applyAward(stateWith(player), { activityTemplateId: 'dsa-medium' });
  assertTrue(result.ok, 'award ok');
  if (!result.ok) return;
  assertEqual(result.player.paths.dsa.totalXP, 520, 'dsa XP');
  assertEqual(result.player.paths.academics.totalXP, 400, 'academics XP unchanged');
  assertEqual(result.player.paths.gate.totalXP, 100, 'gate XP unchanged');
  assertEqual(result.player.globalXP, 1020, 'global XP');
  // Global level derives from global XP alone (1020 → Level 6), never from path levels.
  assertEqual(calculateLevel(result.player.globalXP), 6, 'global level from global XP');
});

console.log('\n[7] Disabled paths receive no rewards');
check('award on a disabled path is rejected and totals stay put', () => {
  const player = makePlayer();
  player.paths.academics.enabled = false;
  const before = structuredClone(player);
  const result = applyAward(stateWith(player), { activityTemplateId: 'academic-task' });
  assertTrue(!result.ok, 'award rejected');
  if (result.ok) return;
  assertEqual(result.reason, 'path-disabled', 'reason');
  assertEqual(player.globalXP, before.globalXP, 'global unchanged');
  assertEqual(player.paths.academics.totalXP, before.paths.academics.totalXP, 'path unchanged');
});

console.log('\n[8] Duplicate rewards are prevented');
check('second award with the same activityId is rejected', () => {
  const first = applyAward(stateWith(makePlayer()), {
    activityId: 'activity-42',
    path: 'dsa',
    amount: 20,
    createdAt: '2026-12-29T10:00:00.000Z',
  });
  assertTrue(first.ok, 'first award ok');
  if (!first.ok) return;
  const second = applyAward(
    { player: first.player, transactions: first.transactions },
    { activityId: 'activity-42', path: 'dsa', amount: 20, createdAt: '2026-12-29T11:00:00.000Z' },
  );
  assertTrue(!second.ok, 'second award rejected');
  if (!second.ok) assertEqual(second.reason, 'duplicate-activity', 'reason');
  assertEqual(first.player.paths.dsa.totalXP, 20, 'XP awarded exactly once');
});

console.log('\n[9] XP reversal works via compensating transaction');
check('reverse restores totals, marks original, blocks double reversal', () => {
  const awarded = applyAward(stateWith(makePlayer()), {
    activityId: 'rev-test-1',
    path: 'gate',
    amount: 50,
    createdAt: '2026-12-29T10:00:00.000Z',
  });
  assertTrue(awarded.ok, 'award ok');
  if (!awarded.ok) return;
  const state = { player: awarded.player, transactions: awarded.transactions };

  const reversed = applyReversal(state, awarded.transaction.id, '2026-12-29T12:00:00.000Z');
  assertTrue(reversed.ok, 'reversal ok');
  if (!reversed.ok) return;
  assertEqual(reversed.player.globalXP, 0, 'global restored');
  assertEqual(reversed.player.paths.gate.totalXP, 0, 'path restored');
  assertEqual(reversed.transaction.amount, -50, 'compensating amount');
  assertEqual(reversed.transaction.type, 'reversed', 'compensating type');
  assertEqual(reversed.transactions.length, 2, 'history preserved (2 entries)');
  const original = reversed.transactions.find((tx) => tx.id === awarded.transaction.id);
  assertEqual(original?.status, 'reversed', 'original marked reversed');

  const again = applyReversal(
    { player: reversed.player, transactions: reversed.transactions },
    awarded.transaction.id,
  );
  assertTrue(!again.ok, 'double reversal rejected');
  if (!again.ok) assertEqual(again.reason, 'already-reversed', 'reason');

  const reverseReversal = applyReversal(
    { player: reversed.player, transactions: reversed.transactions },
    reversed.transaction.id,
  );
  assertTrue(!reverseReversal.ok, 'reversing a reversal rejected');
});

console.log('\n[10] Persistence round-trip (simulated restart)');
check('serialize → deserialize restores player + ledger exactly', () => {
  const seed = buildDemoSeedState();
  const raw = serializeProgressionSnapshot(seed);
  const restored = deserializeProgressionSnapshot(raw);
  assertTrue(restored !== null, 'snapshot parses');
  if (!restored) return;
  assertEqual(restored.player.globalXP, seed.player.globalXP, 'globalXP');
  assertEqual(restored.player.username, seed.player.username, 'username');
  assertEqual(restored.transactions.length, seed.transactions.length, 'ledger length');
  // A restored state keeps working after the "restart".
  const after = applyAward(
    { player: restored.player, transactions: restored.transactions },
    { activityTemplateId: 'study-session', createdAt: '2026-12-29T10:00:00.000Z' },
  );
  assertTrue(after.ok, 'award after restore ok');
});
check('corrupt / foreign snapshots are rejected (seed fallback)', () => {
  assertEqual(deserializeProgressionSnapshot('not json'), null, 'garbage');
  assertEqual(deserializeProgressionSnapshot('{"version":99}'), null, 'wrong version');
  assertEqual(deserializeProgressionSnapshot(null), null, 'missing');
});

console.log('\n[11] Dashboard selectors match the engine');
check('seed totals are internally consistent (global = sum of paths)', () => {
  const seed = buildDemoSeedState();
  const pathSum = PATH_IDS.reduce((sum, p) => sum + seed.player.paths[p].totalXP, 0);
  assertEqual(seed.player.globalXP, pathSum, 'global == sum(paths)');
  assertEqual(seed.player.globalXP, 3180, 'seed global XP');
  const global = getGlobalProgress(seed.player);
  assertEqual(global.level, calculateLevel(seed.player.globalXP), 'dashboard level matches engine');
  assertEqual(global.level, 10, 'seed level');
  assertEqual(global.rank.tier, 'C', 'seed rank');
  assertEqual(global.remainingXP, 70, 'seed remaining to Level 11');
});
check('path view models match per-path engine progress', () => {
  const seed = buildDemoSeedState();
  for (const pathId of PATH_IDS) {
    const view = toPathViewModel(seed.player, pathId);
    const engine = getPathProgress(seed.player, pathId);
    assertEqual(view.level, engine.level, `${pathId} level`);
    assertEqual(view.totalXP, engine.totalXP, `${pathId} totalXP`);
    assertEqual(view.remainingXP, engine.remainingXP, `${pathId} remainingXP`);
  }
});
check('activity history projection is chronological (newest first) and filterable', () => {
  const seed = buildDemoSeedState();
  const all = selectActivityHistory(seed.transactions, 'all');
  assertTrue(all.length >= 2, 'has entries');
  for (let i = 1; i < all.length; i += 1) {
    assertTrue(all[i - 1].createdAt >= all[i].createdAt, 'descending order');
  }
  const dsaOnly = selectActivityHistory(seed.transactions, 'dsa' as PathId);
  assertTrue(dsaOnly.every((item) => item.path === 'dsa'), 'filter restricts to DSA');
});

console.log('\n[Extras] Reward table, streaks, username rules');
check('reward catalog matches the Phase 2 balancing table', () => {
  const expected: Record<string, number> = {
    'study-session': 10,
    'academic-task': 20,
    'dsa-easy': 10,
    'dsa-medium': 20,
    'dsa-hard': 40,
    'gate-lecture': 15,
    'gate-dpp': 20,
    'gate-pyq': 25,
    'mock-test': 50,
    'achievement-add': 30,
  };
  assertEqual(ACTIVITY_CATALOG.length, 10, 'catalog size');
  for (const [id, xp] of Object.entries(expected)) {
    const template = ACTIVITY_CATALOG.find((item) => item.id === id);
    assertEqual(template?.baseXP, xp, `${id} XP`);
  }
});
check('streak: same day holds, yesterday increments, gap resets to 1', () => {
  const base = { currentStreak: 3, longestStreak: 5, lastActiveAt: '2026-12-28T10:00:00.000Z' };
  assertEqual(updateStreakOnActivity(base, '2026-12-28T18:00:00.000Z').currentStreak, 3, 'same day');
  assertEqual(updateStreakOnActivity(base, '2026-12-29T09:00:00.000Z').currentStreak, 4, 'next day');
  const afterGap = updateStreakOnActivity(base, '2027-01-05T09:00:00.000Z');
  assertEqual(afterGap.currentStreak, 1, 'gap resets');
  assertEqual(afterGap.longestStreak, 5, 'longest preserved');
});
check('username validation accepts valid names and rejects invalid ones', () => {
  assertEqual(validateUsername('aarav_dev').error, null, 'valid');
  assertTrue(validateUsername('ab').error !== null, 'too short');
  assertTrue(validateUsername('has space').error !== null, 'space');
  assertTrue(validateUsername('_lead').error !== null, 'leading underscore');
  assertTrue(validateUsername('12345').error !== null, 'needs a letter');
  assertTrue(validateUsername('a'.repeat(21)).error !== null, 'too long');
});
check('seed streak reflects the consecutive Dec 25–28 activity run', () => {
  const seed = buildDemoSeedState();
  assertEqual(seed.player.statistics.currentStreak, 4, 'seed current streak');
  assertTrue(seed.player.statistics.longestStreak >= 6, 'seed longest streak');
  assertEqual(seed.player.statistics.totalActivities, seed.transactions.length, 'activity count matches ledger');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}

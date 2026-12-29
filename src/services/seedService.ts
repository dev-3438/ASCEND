import { INITIAL_PLAYER_XP } from '../constants/progression';
import type { Player } from '../types/player';
import { PATH_IDS, type PathId } from '../types/progression';
import { applyAward, type ProgressionLedgerState } from './progressionService';

/**
 * Deterministic Phase 2 demo seed. Built by running real awards through
 * the engine, so ledger totals, path totals and the global total agree
 * exactly (global = sum of paths, yet level is derived from global XP
 * alone — never from path levels).
 *
 * Used ONLY when no persisted snapshot exists (first launch / demo mode).
 * The backend will replace this with the authoritative player record.
 */

const SEED_PLAYER_ID = 'demo-player-001';
const SEED_CREATED_AT = '2026-11-14T09:00:00.000Z';

interface SeedActivity {
  path: PathId;
  title: string;
  amount: number;
  /** UTC day in Nov/Dec 2026. */
  month: number; // 0-based: 10 = Nov, 11 = Dec
  day: number;
  hourUtc: number;
}

const SEED_PLAN: readonly SeedActivity[] = [
  { path: 'academics', title: 'Study block (demo seed)', amount: 260, month: 10, day: 16, hourUtc: 10 },
  { path: 'dsa', title: 'DSA practice block (demo seed)', amount: 300, month: 10, day: 19, hourUtc: 15 },
  { path: 'gate', title: 'GATE lecture block (demo seed)', amount: 120, month: 10, day: 22, hourUtc: 11 },
  { path: 'achievements', title: 'Milestones logged (demo seed)', amount: 90, month: 10, day: 25, hourUtc: 18 },
  { path: 'academics', title: 'Coursework sprint (demo seed)', amount: 420, month: 10, day: 28, hourUtc: 10 },
  { path: 'dsa', title: 'DSA problem sprint (demo seed)', amount: 320, month: 11, day: 1, hourUtc: 16 },
  { path: 'gate', title: 'GATE DPP session (demo seed)', amount: 120, month: 11, day: 10, hourUtc: 12 },
  { path: 'achievements', title: 'Achievement entries (demo seed)', amount: 90, month: 11, day: 13, hourUtc: 19 },
  { path: 'achievements', title: 'Milestone rewards (demo seed)', amount: 140, month: 11, day: 25, hourUtc: 17 },
  { path: 'academics', title: 'Revision marathon (demo seed)', amount: 740, month: 11, day: 26, hourUtc: 9 },
  { path: 'dsa', title: 'Hard problem set (demo seed)', amount: 360, month: 11, day: 27, hourUtc: 15 },
  { path: 'gate', title: 'PYQ + lecture session (demo seed)', amount: 220, month: 11, day: 28, hourUtc: 11 },
];

function createBlankPlayer(): Player {
  return {
    id: SEED_PLAYER_ID,
    username: 'demo_player',
    avatarId: 'astra-01',
    createdAt: SEED_CREATED_AT,
    educationLevel: 'undergraduate',
    globalXP: INITIAL_PLAYER_XP,
    paths: Object.fromEntries(
      PATH_IDS.map((pathId) => [pathId, { enabled: true, totalXP: 0 }]),
    ) as Player['paths'],
    statistics: {
      totalActivities: 0,
      totalAchievements: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastActiveAt: null,
    },
  };
}

export function buildDemoSeedState(): ProgressionLedgerState {
  let state: ProgressionLedgerState = { player: createBlankPlayer(), transactions: [] };

  SEED_PLAN.forEach((activity, index) => {
    const createdAt = new Date(
      Date.UTC(2026, activity.month, activity.day, activity.hourUtc, 0, 0),
    ).toISOString();
    const result = applyAward(state, {
      activityId: `seed-activity-${index + 1}`,
      activityTitle: activity.title,
      path: activity.path,
      amount: activity.amount,
      description: 'Demo seed activity — opening Phase 2 demo history.',
      createdAt,
    });
    if (result.ok) {
      state = { player: result.player, transactions: result.transactions };
    }
  });

  // The seed window is a partial history: present a longer historic best
  // streak and the demo achievement count, matching the Awards screen.
  state = {
    ...state,
    player: {
      ...state.player,
      statistics: {
        ...state.player.statistics,
        longestStreak: Math.max(state.player.statistics.longestStreak, 6),
        totalAchievements: 3,
      },
    },
  };

  return state;
}

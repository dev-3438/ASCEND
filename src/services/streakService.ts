import { addDaysToKey, dateKeyFromISO, toDateKey } from '../utils/dates';

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveAt: string | null;
}

/**
 * Streak transition for a new activity at `nowISO`:
 * same day → unchanged (min 1), yesterday → +1, older/none → restart at 1.
 */
export function updateStreakOnActivity(state: StreakState, nowISO: string): StreakState {
  const now = new Date(nowISO);
  if (Number.isNaN(now.getTime())) return state;

  const todayKey = toDateKey(now);
  const lastKey = state.lastActiveAt ? dateKeyFromISO(state.lastActiveAt) : null;

  let currentStreak: number;
  if (lastKey === todayKey) {
    currentStreak = Math.max(state.currentStreak, 1);
  } else if (lastKey !== null && lastKey === addDaysToKey(todayKey, -1)) {
    currentStreak = state.currentStreak + 1;
  } else {
    currentStreak = 1;
  }

  return {
    currentStreak,
    longestStreak: Math.max(state.longestStreak, currentStreak),
    lastActiveAt: nowISO,
  };
}

import type { Player } from '../types/player';
import { PATH_IDS } from '../types/progression';
import type { XPTransaction } from '../types/transaction';
import type { ProgressionLedgerState } from './progressionService';

/**
 * Pure (de)serialisation for the persisted progression snapshot.
 * Storage itself (AsyncStorage) lives in the store; keeping this layer
 * pure makes round-trips testable in plain Node.
 */

export const PROGRESSION_STORAGE_KEY = 'ascend.progression.v1';
export const PROGRESSION_SNAPSHOT_VERSION = 1;

export interface ProgressionSnapshot {
  version: number;
  player: Player;
  transactions: XPTransaction[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPlayer(value: unknown): value is Player {
  if (!isRecord(value)) return false;
  if (typeof value.id !== 'string' || typeof value.username !== 'string') return false;
  if (typeof value.avatarId !== 'string' || typeof value.createdAt !== 'string') return false;
  if (!isFiniteNumber(value.globalXP)) return false;
  if (!isRecord(value.paths) || !isRecord(value.statistics)) return false;
  for (const pathId of PATH_IDS) {
    const pathState = value.paths[pathId];
    if (!isRecord(pathState)) return false;
    if (typeof pathState.enabled !== 'boolean' || !isFiniteNumber(pathState.totalXP)) return false;
  }
  const stats = value.statistics;
  return (
    isFiniteNumber(stats.totalActivities) &&
    isFiniteNumber(stats.totalAchievements) &&
    isFiniteNumber(stats.currentStreak) &&
    isFiniteNumber(stats.longestStreak) &&
    (typeof stats.lastActiveAt === 'string' || stats.lastActiveAt === null)
  );
}

function isTransaction(value: unknown): value is XPTransaction {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.playerId === 'string' &&
    typeof value.activityId === 'string' &&
    typeof value.activityTitle === 'string' &&
    typeof value.description === 'string' &&
    typeof value.createdAt === 'string' &&
    (PATH_IDS as readonly string[]).includes(String(value.path)) &&
    isFiniteNumber(value.amount) &&
    (value.type === 'earned' || value.type === 'reversed' || value.type === 'adjustment') &&
    (value.status === 'posted' || value.status === 'reversed')
  );
}

export function serializeProgressionSnapshot(state: ProgressionLedgerState): string {
  const snapshot: ProgressionSnapshot = {
    version: PROGRESSION_SNAPSHOT_VERSION,
    player: state.player,
    transactions: state.transactions,
  };
  return JSON.stringify(snapshot);
}

/** Returns null for missing/corrupt/foreign data — callers fall back to seed. */
export function deserializeProgressionSnapshot(
  raw: string | null,
): ProgressionSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== PROGRESSION_SNAPSHOT_VERSION) return null;
    if (!isPlayer(parsed.player)) return null;
    if (!Array.isArray(parsed.transactions) || !parsed.transactions.every(isTransaction)) {
      return null;
    }
    return {
      version: PROGRESSION_SNAPSHOT_VERSION,
      player: parsed.player,
      transactions: parsed.transactions,
    };
  } catch {
    return null;
  }
}

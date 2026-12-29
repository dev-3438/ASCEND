import type { AchievementRecord, AchievementsHistoryEvent } from '@/types/achievements';
import { isEntityArray, isRecord } from '@/services/moduleXP';

export const ACHIEVEMENTS_STORAGE_KEY = 'ascend.achievements.v1';
export const ACHIEVEMENTS_SNAPSHOT_VERSION = 1;

export interface AchievementsLedgerState {
  records: AchievementRecord[];
  history: AchievementsHistoryEvent[];
}
export interface AchievementsSnapshot extends AchievementsLedgerState { version: number }

export function serializeAchievementsSnapshot(state: AchievementsLedgerState): string {
  return JSON.stringify({ version: ACHIEVEMENTS_SNAPSHOT_VERSION, ...state } satisfies AchievementsSnapshot);
}
export function deserializeAchievementsSnapshot(raw: string | null): AchievementsSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== ACHIEVEMENTS_SNAPSHOT_VERSION) return null;
    if (!isEntityArray(parsed.records)) return null;
    if (!Array.isArray(parsed.history)) return null;
    return { version: ACHIEVEMENTS_SNAPSHOT_VERSION, records: parsed.records as AchievementRecord[], history: parsed.history as AchievementsHistoryEvent[] };
  } catch { return null; }
}

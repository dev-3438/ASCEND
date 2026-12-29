import type { DsaContest, DsaHistoryEvent, DsaPracticeSession, DsaProblem } from '@/types/dsa';
import { isEntityArray, isRecord } from '@/services/moduleXP';

export const DSA_STORAGE_KEY = 'ascend.dsa.v1';
export const DSA_SNAPSHOT_VERSION = 1;

export interface DsaLedgerState {
  problems: DsaProblem[];
  contests: DsaContest[];
  sessions: DsaPracticeSession[];
  history: DsaHistoryEvent[];
}
export interface DsaSnapshot extends DsaLedgerState { version: number }

export function serializeDsaSnapshot(state: DsaLedgerState): string {
  return JSON.stringify({ version: DSA_SNAPSHOT_VERSION, ...state } satisfies DsaSnapshot);
}
export function deserializeDsaSnapshot(raw: string | null): DsaSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== DSA_SNAPSHOT_VERSION) return null;
    if (!isEntityArray(parsed.problems) || !isEntityArray(parsed.contests) || !isEntityArray(parsed.sessions)) return null;
    if (!Array.isArray(parsed.history)) return null;
    return {
      version: DSA_SNAPSHOT_VERSION,
      problems: parsed.problems as DsaProblem[],
      contests: parsed.contests as DsaContest[],
      sessions: parsed.sessions as DsaPracticeSession[],
      history: parsed.history as DsaHistoryEvent[],
    };
  } catch { return null; }
}

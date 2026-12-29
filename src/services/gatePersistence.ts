import type { GateDppSession, GateHistoryEvent, GateLecture, GateMockTest, GateProfile, GatePyqSession, GateRevision, GateSubject, GateTopic } from '@/types/gate';
import { isEntityArray, isRecord } from '@/services/moduleXP';

export const GATE_STORAGE_KEY = 'ascend.gate.v1';
export const GATE_SNAPSHOT_VERSION = 1;

export interface GateLedgerState {
  profile: GateProfile | null;
  subjects: GateSubject[];
  topics: GateTopic[];
  lectures: GateLecture[];
  dppSessions: GateDppSession[];
  pyqSessions: GatePyqSession[];
  mocks: GateMockTest[];
  revisions: GateRevision[];
  history: GateHistoryEvent[];
}
export interface GateSnapshot extends GateLedgerState { version: number }

export function serializeGateSnapshot(state: GateLedgerState): string {
  return JSON.stringify({ version: GATE_SNAPSHOT_VERSION, ...state } satisfies GateSnapshot);
}
export function deserializeGateSnapshot(raw: string | null): GateSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== GATE_SNAPSHOT_VERSION) return null;
    if (!(parsed.profile === null || (isRecord(parsed.profile) && typeof parsed.profile.id === 'string'))) return null;
    for (const key of ['subjects', 'topics', 'lectures', 'dppSessions', 'pyqSessions', 'mocks', 'revisions'] as const) {
      if (!isEntityArray(parsed[key])) return null;
    }
    if (!Array.isArray(parsed.history)) return null;
    return {
      version: GATE_SNAPSHOT_VERSION,
      profile: parsed.profile as GateProfile | null,
      subjects: parsed.subjects as GateSubject[], topics: parsed.topics as GateTopic[],
      lectures: parsed.lectures as GateLecture[], dppSessions: parsed.dppSessions as GateDppSession[],
      pyqSessions: parsed.pyqSessions as GatePyqSession[], mocks: parsed.mocks as GateMockTest[],
      revisions: parsed.revisions as GateRevision[], history: parsed.history as GateHistoryEvent[],
    };
  } catch { return null; }
}

import type {
  AcademicHistoryEvent,
  AcademicSubject,
  AcademicTerm,
  EducationProfile,
  GradingScheme,
} from '../types/academic';

/**
 * Pure (de)serialisation for the academics snapshot — mirrors the Phase 2
 * persistence pattern. AsyncStorage wiring lives in the store.
 * Stored under its OWN key: Phase 2 progression data is untouched, so no
 * migration of existing snapshots is required for Phase 3.1.
 */

export const ACADEMICS_STORAGE_KEY = 'ascend.academics.v1';
export const ACADEMICS_SNAPSHOT_VERSION = 1;

export interface AcademicsSnapshot {
  version: number;
  profile: EducationProfile | null;
  terms: AcademicTerm[];
  subjects: AcademicSubject[];
  schemes: GradingScheme[];
  activeSchemeId: string | null;
  history: AcademicHistoryEvent[];
}

export interface AcademicsLedgerState {
  profile: EducationProfile | null;
  terms: AcademicTerm[];
  subjects: AcademicSubject[];
  schemes: GradingScheme[];
  activeSchemeId: string | null;
  history: AcademicHistoryEvent[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isEntityArray(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.every((item) => isRecord(item) && typeof item.id === 'string')
  );
}

export function serializeAcademicsSnapshot(state: AcademicsLedgerState): string {
  const snapshot: AcademicsSnapshot = { version: ACADEMICS_SNAPSHOT_VERSION, ...state };
  return JSON.stringify(snapshot);
}

export function deserializeAcademicsSnapshot(raw: string | null): AcademicsSnapshot | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (parsed.version !== ACADEMICS_SNAPSHOT_VERSION) return null;
    if (!(parsed.profile === null || (isRecord(parsed.profile) && typeof parsed.profile.id === 'string'))) {
      return null;
    }
    if (!isEntityArray(parsed.terms)) return null;
    if (!isEntityArray(parsed.subjects)) return null;
    if (!isEntityArray(parsed.schemes)) return null;
    if (!Array.isArray(parsed.history)) return null;
    if (!(typeof parsed.activeSchemeId === 'string' || parsed.activeSchemeId === null)) return null;
    return {
      version: ACADEMICS_SNAPSHOT_VERSION,
      profile: parsed.profile as EducationProfile | null,
      terms: parsed.terms as AcademicTerm[],
      subjects: parsed.subjects as AcademicSubject[],
      schemes: parsed.schemes as GradingScheme[],
      activeSchemeId: parsed.activeSchemeId as string | null,
      history: parsed.history as AcademicHistoryEvent[],
    };
  } catch {
    return null;
  }
}

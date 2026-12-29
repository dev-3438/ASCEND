/**
 * Hybrid progression model (Phase 2).
 *
 * Two deliberately separate layers:
 * - Global progression: one lifetime XP total earned from every enabled path.
 * - Path progression: each path keeps its own lifetime XP total.
 *
 * Levels and ranks are ALWAYS derived from XP totals through the
 * progression service — they are never stored, so they can never drift
 * from the ledger. Global level is never derived from path levels.
 */

export type PathId = 'academics' | 'dsa' | 'gate' | 'achievements';

/** Alias matching the Phase 2 brief's vocabulary. */
export type ProgressionPath = PathId;

export const PATH_IDS: readonly PathId[] = ['academics', 'dsa', 'gate', 'achievements'];

/** Stored per-path state. Level is derived from totalXP, never stored. */
export interface PathProgressionState {
  enabled: boolean;
  totalXP: number;
}

export type PathsState = Record<PathId, PathProgressionState>;

/** Derived level position for any lifetime XP total (global or per-path). */
export interface LevelProgress {
  level: number;
  totalXP: number;
  /** XP earned inside the current level. */
  currentLevelXP: number;
  /** XP span of the current level (amount needed from its start to the next). */
  xpToNextLevel: number;
  /** XP still needed to reach the next level. */
  remainingXP: number;
  progressRatio: number;
  cumulativeXPForLevel: number;
  cumulativeXPForNextLevel: number;
}

/** Derived rank for a global level. Rank follows global level only. */
export interface RankInfo {
  /** Single-letter tier, e.g. "D". */
  tier: string;
  /** Display label, e.g. "D-RANK". */
  label: string;
  title: string;
  minLevel: number;
  maxLevel: number | null;
  nextTier: string | null;
  levelsToNextRank: number | null;
}

/** View model consumed by PathCard. Built by playerSelectors from stored state. */
export interface PathViewModel {
  id: PathId;
  title: string;
  subtitle: string;
  enabled: boolean;
  level: number;
  totalXP: number;
  currentLevelXP: number;
  xpToNextLevel: number;
  remainingXP: number;
  progressRatio: number;
  /** Optional Phase 3 domain headline (CGPA, problems solved…) — demo only for now. */
  statLabel?: string;
  statValue?: string;
}

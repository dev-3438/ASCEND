import type { PathsState } from './progression';

/** ASCEND is for students broadly — never assume an engineering degree. */
export type EducationLevel =
  | 'school'
  | 'diploma'
  | 'undergraduate'
  | 'postgraduate'
  | 'other';

export interface PlayerStatistics {
  totalActivities: number;
  totalAchievements: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveAt: string | null;
}

/**
 * Canonical player profile (Phase 2).
 * `globalXP` is the lifetime global total; global level/rank derive from it.
 * Each entry in `paths` likewise stores only enabled + lifetime path XP.
 */
export interface Player {
  id: string;
  username: string;
  avatarId: string;
  /** ISO timestamp. */
  createdAt: string;
  educationLevel: EducationLevel;
  globalXP: number;
  paths: PathsState;
  statistics: PlayerStatistics;
}

/** @deprecated Phase 1 name kept as an alias during the Phase 2 migration. */
export type PlayerProfile = Player;

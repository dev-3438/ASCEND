export type DsaDifficulty = 'easy' | 'medium' | 'hard';
export type DsaProblemStatus = 'attempted' | 'solved' | 'revisited' | 'unsolved';

export interface DsaProblem {
  id: string;
  playerId: string;
  title: string;
  platform: string;
  url: string | null;
  difficulty: DsaDifficulty;
  topic: string;
  subtopic: string;
  /** YYYY-MM-DD or null. */
  dateSolved: string | null;
  timeTakenMinutes: number | null;
  notes: string;
  solutionReference: string;
  status: DsaProblemStatus;
  attempts: number;
  revisionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DsaContest {
  id: string;
  playerId: string;
  name: string;
  platform: string;
  date: string;
  problemsAttempted: number;
  problemsSolved: number;
  rank: number | null;
  ratingBefore: number | null;
  ratingAfter: number | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface DsaPracticeSession {
  id: string;
  playerId: string;
  /** YYYY-MM-DD session date. */
  date: string;
  durationMinutes: number;
  topicsPracticed: string[];
  problemsAttempted: number;
  problemsSolved: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type DsaHistoryEventType =
  | 'problem-created' | 'problem-solved' | 'problem-updated' | 'problem-revisited'
  | 'problem-invalidated' | 'problem-deleted' | 'contest-created' | 'contest-updated'
  | 'contest-deleted' | 'session-created' | 'session-updated' | 'session-deleted';

export interface DsaHistoryEvent {
  id: string;
  playerId: string;
  type: DsaHistoryEventType;
  title: string;
  description: string;
  entityType: 'problem' | 'contest' | 'session';
  entityId: string | null;
  createdAt: string;
}

export interface ProblemInput {
  title: string; platform: string; url: string; difficulty: DsaDifficulty;
  topic: string; subtopic: string; dateSolved: string; timeTakenMinutes: string;
  notes: string; solutionReference: string; status: DsaProblemStatus; attempts: string;
}
export interface ContestInput {
  name: string; platform: string; date: string; problemsAttempted: string;
  problemsSolved: string; rank: string; ratingBefore: string; ratingAfter: string; notes: string;
}
export interface SessionInput {
  date: string; durationMinutes: string; topicsPracticed: string;
  problemsAttempted: string; problemsSolved: string; notes: string;
}

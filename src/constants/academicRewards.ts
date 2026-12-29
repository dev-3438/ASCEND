import type { XPTransaction } from '../types/transaction';

/**
 * Academics XP rewards (provisional balancing, Phase 3.1).
 * Awarded exclusively through the Phase 2 progression engine with stable,
 * entity-scoped activity ids — editing a record can never re-award same
 * activity (engine duplicate guard), so XP cannot be farmed by edits.
 */
export const ACADEMIC_XP_REWARDS = {
  subjectAdded: 5,
  marksFinalized: 15,
  semesterCompleted: 50,
  profileCompleted: 25,
  /** Reuses the Phase 2 catalog template `study-session` (10 XP). */
  studySession: 10,
} as const;

export function subjectAddedActivityId(subjectId: string): string {
  return `academics:subject-added:${subjectId}`;
}

export function marksFinalizedActivityId(subjectId: string): string {
  return `academics:marks-finalized:${subjectId}`;
}

export function semesterCompletedActivityId(termId: string): string {
  return `academics:semester-completed:${termId}`;
}

export function profileCompletedActivityId(playerId: string): string {
  return `academics:profile-completed:${playerId}`;
}

/** Posted earned transactions for the given stable activity ids (for reversals on delete). */
export function findPostedRewardTransactions(
  transactions: readonly XPTransaction[],
  activityIds: readonly string[],
): XPTransaction[] {
  const wanted = new Set(activityIds);
  return transactions.filter(
    (tx) => tx.type === 'earned' && tx.status === 'posted' && wanted.has(tx.activityId),
  );
}

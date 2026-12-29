import type { PathId } from './progression';

export type XPTransactionType = 'earned' | 'reversed' | 'adjustment';
export type XPTransactionStatus = 'posted' | 'reversed';

/**
 * One ledger entry. XP never changes without a transaction explaining why.
 * Corrections are compensating `reversed` entries — history is never deleted
 * or silently overwritten (the original entry's status flips to `reversed`).
 */
export interface XPTransaction {
  id: string;
  playerId: string;
  /** Unique activity instance this reward belongs to (duplicate guard). */
  activityId: string;
  activityTitle: string;
  path: PathId;
  /** Signed amount: positive for earned, negative for a reversal. */
  amount: number;
  type: XPTransactionType;
  description: string;
  /** ISO timestamp. */
  createdAt: string;
  status: XPTransactionStatus;
  /** Set on a reversal entry: the transaction it compensates. */
  reversesTransactionId?: string;
}

import type { PathId } from './progression';
import type { XPTransactionType } from './transaction';

/** Configurable reward definition (constants/rewards.ts). */
export interface ActivityTemplate {
  id: string;
  title: string;
  path: PathId;
  baseXP: number;
  category: string;
}

/** UI-ready projection of an XP transaction for history lists. */
export interface ActivityHistoryItem {
  /** Transaction id. */
  id: string;
  activityId: string;
  title: string;
  description: string;
  path: PathId;
  /** Signed XP amount. */
  amount: number;
  type: XPTransactionType;
  createdAt: string;
  isReversal: boolean;
  /** True when this earned entry can still be reversed. */
  canReverse: boolean;
}

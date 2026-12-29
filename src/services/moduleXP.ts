import { useProgressionStore } from '@/stores/progressionStore';
import type { PathId } from '@/types/progression';
import type { XPTransaction } from '@/types/transaction';

/** Shared Phase 2 XP bridge for all Phase 3 modules. Never duplicates engine logic. */
export function awardPathXP(input: {
  path: PathId;
  activityId: string;
  amount: number;
  activityTitle: string;
  description: string;
}): void {
  useProgressionStore.getState().awardActivity({ ...input, source: 'module' });
}

export function findPostedTransactions(activityIds: readonly string[]): XPTransaction[] {
  const wanted = new Set(activityIds);
  return useProgressionStore
    .getState()
    .transactions.filter((tx) => tx.type === 'earned' && tx.status === 'posted' && wanted.has(tx.activityId));
}

export function reversePostedRewards(activityIds: readonly string[]): void {
  const targets = findPostedTransactions(activityIds);
  for (const tx of targets) {
    useProgressionStore.getState().reverseTransaction(tx.id);
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isEntityArray(value: unknown): boolean {
  return Array.isArray(value) && value.every((item) => isRecord(item) && typeof item.id === 'string');
}

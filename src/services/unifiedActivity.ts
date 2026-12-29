import type { PathId } from '@/types/progression';
import type { XPTransaction } from '@/types/transaction';
import { PATH_IDS } from '@/types/progression';

export interface DomainHistoryLike {
  id: string;
  title: string;
  description: string;
  createdAt: string;
}

export interface UnifiedActivityItem {
  id: string;
  path: PathId;
  title: string;
  description: string;
  createdAt: string;
  /** 'xp' = ledger entry (xpAmount signed), 'domain' = module record event. */
  kind: 'xp' | 'domain';
  xpAmount: number | null;
}

/**
 * Unified timeline merging the XP ledger with each module's own history.
 * The two stay logically distinct: ledger entries carry amounts/reversals,
 * domain events carry record changes. Disabled paths are filtered by caller.
 */
export function buildUnifiedActivity(input: {
  transactions: readonly XPTransaction[];
  academicsHistory: readonly DomainHistoryLike[];
  dsaHistory: readonly DomainHistoryLike[];
  gateHistory: readonly DomainHistoryLike[];
  achievementsHistory: readonly DomainHistoryLike[];
  enabledPaths?: readonly PathId[] | null;
  limit?: number;
}): UnifiedActivityItem[] {
  const enabled = input.enabledPaths ? new Set<PathId>(input.enabledPaths) : null;
  const items: UnifiedActivityItem[] = [];

  for (const tx of input.transactions) {
    if (enabled && !enabled.has(tx.path)) continue;
    items.push({
      id: `xp-${tx.id}`, path: tx.path, title: tx.activityTitle, description: tx.description,
      createdAt: tx.createdAt, kind: 'xp', xpAmount: tx.amount,
    });
  }
  const pushDomain = (path: PathId, events: readonly DomainHistoryLike[]) => {
    if (enabled && !enabled.has(path)) return;
    for (const e of events) {
      items.push({ id: `domain-${path}-${e.id}`, path, title: e.title, description: e.description, createdAt: e.createdAt, kind: 'domain', xpAmount: null });
    }
  };
  pushDomain('academics', input.academicsHistory);
  pushDomain('dsa', input.dsaHistory);
  pushDomain('gate', input.gateHistory);
  pushDomain('achievements', input.achievementsHistory);

  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  void PATH_IDS;
  return input.limit ? items.slice(0, input.limit) : items;
}

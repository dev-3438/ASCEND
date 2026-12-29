import { PATH_META } from '../constants/paths';
import type { Player } from '../types/player';
import type { LevelProgress, PathId, PathViewModel, RankInfo } from '../types/progression';
import type { ActivityHistoryItem } from '../types/activity';
import type { XPTransaction } from '../types/transaction';
import { getLevelProgress, calculateRank } from './progressionService';

export interface GlobalProgressView extends LevelProgress {
  rank: RankInfo;
}

/** Everything the dashboard/profile need about global progression. */
export function getGlobalProgress(player: Player): GlobalProgressView {
  const progress = getLevelProgress(player.globalXP);
  return { ...progress, rank: calculateRank(progress.level) };
}

export function getPathProgress(
  player: Player,
  pathId: PathId,
): LevelProgress & { enabled: boolean } {
  const pathState = player.paths[pathId];
  return { ...getLevelProgress(pathState?.totalXP ?? 0), enabled: pathState?.enabled ?? false };
}

export function getEnabledPathIds(player: Player): PathId[] {
  return (Object.keys(player.paths) as PathId[]).filter((pathId) => player.paths[pathId]?.enabled);
}

export interface DemoPathStat {
  statLabel: string;
  statValue: string;
}

/** Builds the PathCard view model from stored state (+ optional Phase 3 demo stat). */
export function toPathViewModel(
  player: Player,
  pathId: PathId,
  demoStat?: DemoPathStat,
): PathViewModel {
  const meta = PATH_META[pathId];
  const progress = getPathProgress(player, pathId);
  return {
    id: pathId,
    title: meta.title,
    subtitle: meta.subtitle,
    enabled: progress.enabled,
    level: progress.level,
    totalXP: progress.totalXP,
    currentLevelXP: progress.currentLevelXP,
    xpToNextLevel: progress.xpToNextLevel,
    remainingXP: progress.remainingXP,
    progressRatio: progress.progressRatio,
    statLabel: demoStat?.statLabel,
    statValue: demoStat?.statValue,
  };
}

/* ------------------------- Activity projections ------------------------- */

function byCreatedAtDesc(a: XPTransaction, b: XPTransaction): number {
  return b.createdAt.localeCompare(a.createdAt);
}

export function selectTransactionsChronological(
  transactions: readonly XPTransaction[],
): XPTransaction[] {
  return [...transactions].sort(byCreatedAtDesc);
}

export function selectRecentActivities(
  transactions: readonly XPTransaction[],
  limit = 5,
): XPTransaction[] {
  return selectTransactionsChronological(transactions).slice(0, limit);
}

export function toActivityHistoryItem(tx: XPTransaction): ActivityHistoryItem {
  const isReversal = tx.type === 'reversed';
  return {
    id: tx.id,
    activityId: tx.activityId,
    title: tx.activityTitle,
    description: tx.description,
    path: tx.path,
    amount: tx.amount,
    type: tx.type,
    createdAt: tx.createdAt,
    isReversal,
    canReverse: tx.type === 'earned' && tx.status === 'posted',
  };
}

export function selectActivityHistory(
  transactions: readonly XPTransaction[],
  filter: PathId | 'all' = 'all',
): ActivityHistoryItem[] {
  return selectTransactionsChronological(transactions)
    .filter((tx) => filter === 'all' || tx.path === filter)
    .map(toActivityHistoryItem);
}

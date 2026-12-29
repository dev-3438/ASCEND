import { XP_CURVE } from '../constants/progression';
import { RANK_TIERS } from '../constants/ranks';
import { getActivityTemplate } from '../constants/rewards';
import type { Player } from '../types/player';
import type { LevelProgress, PathId, RankInfo } from '../types/progression';
import type { XPTransaction } from '../types/transaction';
import { createId } from '../utils/id';
import { updateStreakOnActivity } from './streakService';

/**
 * Pure progression engine (Phase 2). No React, no storage — every function
 * takes state and returns new state, which keeps the logic unit-testable
 * and ready to move behind a backend later.
 */

export interface ProgressionLedgerState {
  player: Player;
  transactions: XPTransaction[];
}

/** XP needed to advance FROM `level` TO `level + 1`. */
export function xpRequiredToAdvanceFromLevel(level: number): number {
  const safeLevel = Math.max(Math.floor(level), 1);
  return XP_CURVE.baseXPForLevelUp + (safeLevel - 1) * XP_CURVE.additionalXPPerLevel;
}

/** Lifetime XP at which `level` begins (level 1 begins at 0). */
export function cumulativeXPForLevel(level: number): number {
  const safeLevel = Math.max(Math.floor(level), 1);
  const steps = safeLevel - 1;
  // Sum of the arithmetic progression of level-up costs (closed form).
  return (
    steps * XP_CURVE.baseXPForLevelUp +
    XP_CURVE.additionalXPPerLevel * ((steps - 1) * steps) / 2
  );
}

export function calculateLevel(totalXP: number): number {
  const safeTotal = Math.max(Math.floor(totalXP), 0);
  let level = 1;
  // Reasonable lifetime XP bounds this loop tightly (levels grow slowly).
  while (safeTotal >= cumulativeXPForLevel(level + 1)) {
    level += 1;
  }
  return level;
}

export function getLevelProgress(totalXP: number): LevelProgress {
  const safeTotal = Math.max(Math.floor(totalXP), 0);
  const level = calculateLevel(safeTotal);
  const cumulativeXPForCurrent = cumulativeXPForLevel(level);
  const spans = xpRequiredToAdvanceFromLevel(level);
  return {
    level,
    totalXP: safeTotal,
    currentLevelXP: safeTotal - cumulativeXPForCurrent,
    xpToNextLevel: spans,
    remainingXP: Math.max(spans - (safeTotal - cumulativeXPForCurrent), 0),
    progressRatio: spans > 0 ? (safeTotal - cumulativeXPForCurrent) / spans : 0,
    cumulativeXPForLevel: cumulativeXPForCurrent,
    cumulativeXPForNextLevel: cumulativeXPForCurrent + spans,
  };
}

/** Path progression uses the same curve, applied to that path's own XP. */
export const calculatePathProgression = getLevelProgress;

export function calculateRank(level: number): RankInfo {
  const safeLevel = Math.max(Math.floor(level), 1);
  const current =
    RANK_TIERS.find(
      (tier) => safeLevel >= tier.minLevel && (tier.maxLevel === null || safeLevel <= tier.maxLevel),
    ) ?? RANK_TIERS[0];
  const index = RANK_TIERS.indexOf(current);
  const next = index >= 0 && index < RANK_TIERS.length - 1 ? RANK_TIERS[index + 1] : null;
  return {
    tier: current.tier,
    label: `${current.tier}-RANK`,
    title: current.title,
    minLevel: current.minLevel,
    maxLevel: current.maxLevel,
    nextTier: next ? next.tier : null,
    levelsToNextRank: next ? Math.max(next.minLevel - safeLevel, 0) : null,
  };
}

/* ------------------------------------------------------------------ */
/* Award / reverse                                                     */
/* ------------------------------------------------------------------ */

export interface AwardXPInput {
  /** Catalog template id (src/constants/rewards.ts). */
  activityTemplateId?: string;
  /** Explicit activity instance id. Generated when omitted (demo log taps). */
  activityId?: string;
  activityTitle?: string;
  path?: PathId;
  amount?: number;
  description?: string;
  /** ISO timestamp; defaults to now. Explicit values make tests deterministic. */
  createdAt?: string;
  /**
   * Origin of the award: module awards and gamification rewards set this so the
   * progression store does not also emit a generic XP event for them (module
   * stores emit semantic events; gamification rewards are already events).
   */
  source?: 'module' | 'gamification' | 'direct';
}

export interface AwardOutcome {
  transaction: XPTransaction;
  globalBefore: LevelProgress;
  globalAfter: LevelProgress;
  pathBefore: LevelProgress;
  pathAfter: LevelProgress;
  rankBefore: RankInfo;
  rankAfter: RankInfo;
}

export type ApplyAwardResult =
  | ({ ok: true; player: Player; transactions: XPTransaction[] } & AwardOutcome)
  | { ok: false; reason: AwardFailureReason; message: string };

export type AwardFailureReason =
  | 'unknown-activity'
  | 'missing-path'
  | 'path-disabled'
  | 'duplicate-activity'
  | 'invalid-amount';

export function applyAward(state: ProgressionLedgerState, input: AwardXPInput): ApplyAwardResult {
  const template = input.activityTemplateId
    ? getActivityTemplate(input.activityTemplateId)
    : undefined;
  if (input.activityTemplateId && !template) {
    return { ok: false, reason: 'unknown-activity', message: 'Unknown activity template.' };
  }

  const path: PathId | undefined = input.path ?? template?.path;
  if (!path) {
    return { ok: false, reason: 'missing-path', message: 'An activity needs a progression path.' };
  }

  const amount = Math.floor(input.amount ?? template?.baseXP ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, reason: 'invalid-amount', message: 'XP amount must be a positive whole number.' };
  }

  const { player, transactions } = state;
  const pathState = player.paths[path];
  if (!pathState || !pathState.enabled) {
    return { ok: false, reason: 'path-disabled', message: 'That progression path is disabled.' };
  }

  const activityId = input.activityId ?? createId(`act-${template?.id ?? path}`);
  const alreadyRewarded = transactions.some(
    (tx) => tx.type === 'earned' && tx.activityId === activityId,
  );
  if (alreadyRewarded) {
    return {
      ok: false,
      reason: 'duplicate-activity',
      message: 'This activity has already been rewarded.',
    };
  }

  const createdAt = input.createdAt ?? new Date().toISOString();
  const activityTitle = input.activityTitle ?? template?.title ?? 'Activity completed';

  const globalBefore = getLevelProgress(player.globalXP);
  const pathBefore = getLevelProgress(pathState.totalXP);
  const rankBefore = calculateRank(globalBefore.level);

  const streak = updateStreakOnActivity(player.statistics, createdAt);
  const nextPlayer: Player = {
    ...player,
    globalXP: player.globalXP + amount,
    paths: {
      ...player.paths,
      [path]: { ...pathState, totalXP: pathState.totalXP + amount },
    },
    statistics: {
      ...player.statistics,
      ...streak,
      totalActivities: player.statistics.totalActivities + 1,
    },
  };

  const transaction: XPTransaction = {
    id: createId('tx'),
    playerId: player.id,
    activityId,
    activityTitle,
    path,
    amount,
    type: 'earned',
    description: input.description ?? template?.title ?? activityTitle,
    createdAt,
    status: 'posted',
  };

  const globalAfter = getLevelProgress(nextPlayer.globalXP);
  const pathAfter = getLevelProgress(nextPlayer.paths[path].totalXP);

  return {
    ok: true,
    player: nextPlayer,
    transactions: [...transactions, transaction],
    transaction,
    globalBefore,
    globalAfter,
    pathBefore,
    pathAfter,
    rankBefore,
    rankAfter: calculateRank(globalAfter.level),
  };
}

export type ReverseFailureReason = 'transaction-not-found' | 'not-reversible' | 'already-reversed';

export type ApplyReversalResult =
  | ({ ok: true; player: Player; transactions: XPTransaction[] } & AwardOutcome)
  | { ok: false; reason: ReverseFailureReason; message: string };

/**
 * Reverses a posted earned transaction via a compensating entry.
 * The original entry stays in history with status `reversed`.
 */
export function applyReversal(
  state: ProgressionLedgerState,
  transactionId: string,
  createdAt: string = new Date().toISOString(),
): ApplyReversalResult {
  const { player, transactions } = state;
  const original = transactions.find((tx) => tx.id === transactionId);
  if (!original) {
    return { ok: false, reason: 'transaction-not-found', message: 'Transaction not found.' };
  }
  if (original.type !== 'earned') {
    return { ok: false, reason: 'not-reversible', message: 'Only earned XP can be reversed.' };
  }
  if (original.status === 'reversed') {
    return { ok: false, reason: 'already-reversed', message: 'This reward was already reversed.' };
  }

  const pathState = player.paths[original.path];
  const globalBefore = getLevelProgress(player.globalXP);
  const pathBefore = getLevelProgress(pathState?.totalXP ?? 0);
  const rankBefore = calculateRank(globalBefore.level);

  const nextPlayer: Player = {
    ...player,
    globalXP: Math.max(player.globalXP - original.amount, 0),
    paths: pathState
      ? {
          ...player.paths,
          [original.path]: {
            ...pathState,
            totalXP: Math.max(pathState.totalXP - original.amount, 0),
          },
        }
      : player.paths,
  };

  const reversal: XPTransaction = {
    id: createId('tx'),
    playerId: player.id,
    activityId: `${original.activityId}:reversal`,
    activityTitle: `Reversal — ${original.activityTitle}`,
    path: original.path,
    amount: -original.amount,
    type: 'reversed',
    description: `Reversed reward for “${original.activityTitle}”.`,
    createdAt,
    status: 'posted',
    reversesTransactionId: original.id,
  };

  const nextTransactions = transactions.map((tx) =>
    tx.id === original.id ? { ...tx, status: 'reversed' as const } : tx,
  );

  const globalAfter = getLevelProgress(nextPlayer.globalXP);
  const pathAfter = getLevelProgress(nextPlayer.paths[original.path]?.totalXP ?? 0);

  return {
    ok: true,
    player: nextPlayer,
    transactions: [...nextTransactions, reversal],
    transaction: reversal,
    globalBefore,
    globalAfter,
    pathBefore,
    pathAfter,
    rankBefore,
    rankAfter: calculateRank(globalAfter.level),
  };
}

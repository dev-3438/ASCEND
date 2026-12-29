import type { ActivityEvent, ActivityEventType, GamificationCelebration, Quest, RewardIntent } from '@/types/gamification';
import type { PathId } from '@/types/progression';
import { useProgressionStore } from '@/stores/progressionStore';
import { useGamificationStore } from '@/stores/gamificationStore';
import { useQuestsStore } from '@/stores/questsStore';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { getGlobalProgress, getPathProgress } from '@/services/playerSelectors';
import { toDateKey } from '@/utils/dates';
import {
  claimQuest, createActivityEvent, generateQuests, processGamificationEvent,
  type GamificationCore, type ProcessContext,
} from '@/services/gamificationService';
import { registerXPAwardHandler, type XPAwardNotification } from '@/services/gamificationBridge';

/**
 * Orchestrator: the only place where gamification events meet the stores and the
 * Phase 2 XP engine. Module stores emit events; rewards always flow back through
 * `progressionStore.awardActivity` with source 'gamification' (no second ledger).
 */

function assembleCore(): GamificationCore {
  const g = useGamificationStore.getState();
  return {
    quests: useQuestsStore.getState().quests,
    processedEventIds: g.processedEventIds,
    processedSourceKeys: g.processedSourceKeys,
    counters: g.counters,
    streak: g.streak,
    achievementUnlocks: g.achievementUnlocks,
    milestoneUnlocks: g.milestoneUnlocks,
  };
}

function persistCore(core: GamificationCore, newEvents?: ActivityEvent[], celebrations?: GamificationCelebration[]): void {
  useQuestsStore.getState().setQuests(core.quests);
  useGamificationStore.getState().commitCore(
    {
      processedEventIds: core.processedEventIds,
      processedSourceKeys: core.processedSourceKeys,
      counters: core.counters,
      streak: core.streak,
      achievementUnlocks: core.achievementUnlocks,
      milestoneUnlocks: core.milestoneUnlocks,
    },
    newEvents,
    celebrations,
  );
}

function awardReward(reward: RewardIntent): boolean {
  const before = getGlobalProgress(useProgressionStore.getState().player);
  const result = useProgressionStore.getState().awardActivity({
    activityId: reward.activityId,
    path: reward.path,
    amount: reward.amount,
    activityTitle: reward.activityTitle,
    description: reward.description,
    source: 'gamification',
  });
  if (!result.ok) return false;
  const after = getGlobalProgress(useProgressionStore.getState().player);
  const notifications = useNotificationsStore.getState();
  notifications.addNotifications([{
    playerId: afterPlayerId(), type: 'xp-earned', category: 'xp',
    title: `+${reward.amount} XP`, description: `${reward.activityTitle} — ${reward.description}`,
    createdAt: new Date().toISOString(), relatedPath: reward.path, relatedQuestId: null, relatedAchievementId: null, route: '/activity-history',
  }]);
  if (after.level > before.level) {
    notifications.addNotifications([{
      playerId: afterPlayerId(), type: 'level-up', category: 'level',
      title: `Level ${after.level} reached`, description: `Global level increased from ${before.level} to ${after.level}.`,
      createdAt: new Date().toISOString(), relatedPath: reward.path, relatedQuestId: null, relatedAchievementId: null, route: '/(tabs)/profile',
    }]);
  }
  if (after.rank.tier !== before.rank.tier) {
    notifications.addNotifications([{
      playerId: afterPlayerId(), type: 'rank-up', category: 'level',
      title: `${after.rank.label} achieved`, description: `Rank increased from ${before.rank.label} to ${after.rank.label}.`,
      createdAt: new Date().toISOString(), relatedPath: reward.path, relatedQuestId: null, relatedAchievementId: null, route: '/(tabs)/profile',
    }]);
  }
  return true;
}

function afterPlayerId(): string {
  return useProgressionStore.getState().player.id;
}

function makeCtx(eventTimestamp: string): ProcessContext {
  return {
    globalLevel: getGlobalProgress(useProgressionStore.getState().player).level,
    playerId: afterPlayerId(),
    nowISO: eventTimestamp,
  };
}

function processAndApply(event: ActivityEvent): void {
  if (!useGamificationStore.getState().hasHydrated || !useQuestsStore.getState().hasHydrated) return;
  const core = assembleCore();
  const result = processGamificationEvent(core, event, makeCtx(event.timestamp));
  if (result.duplicate) return;
  persistCore(result.core, [event], result.celebrations);
  for (const reward of result.rewards) awardReward(reward);
  if (result.notifications.length) useNotificationsStore.getState().addNotifications(result.notifications);
}

/** Emit a standardized activity event from any progression module. Never throws. */
export function emitActivityEvent(input: {
  type: ActivityEventType;
  source: PathId | 'system';
  sourceActivityId: string;
  xpAmount?: number;
  metadata?: Record<string, string | number | boolean | null>;
}): void {
  try {
    const player = useProgressionStore.getState().player;
    const event = createActivityEvent({
      playerId: player.id,
      type: input.type,
      source: input.source,
      sourceActivityId: input.sourceActivityId,
      localDate: toDateKey(new Date()),
      metadata: { ...(input.metadata ?? {}), xpAmount: input.xpAmount ?? null },
    });
    processAndApply(event);
  } catch (error) {
    console.warn('[ASCEND] Failed to emit gamification event', error);
  }
}

/** Emit a reversal event when a source activity is deleted/invalidated. */
export function emitReversalEvent(input: {
  source: PathId;
  sourceActivityIds: readonly string[];
  xpAmount?: number;
  label: string;
}): void {
  try {
    const player = useProgressionStore.getState().player;
    const event = createActivityEvent({
      playerId: player.id,
      type: 'ACTIVITY_REVERSED',
      source: input.source,
      sourceActivityId: `reversal:${input.sourceActivityIds.join(',')}`,
      localDate: toDateKey(new Date()),
      metadata: {
        sourceActivityIds: input.sourceActivityIds.join(','),
        xpAmount: input.xpAmount ?? 0,
        label: input.label,
      },
    });
    // processGamificationEvent expects string[] in metadata for reversed ids; join handled there via split fallback.
    processAndApply(normalizeReversal(event));
  } catch (error) {
    console.warn('[ASCEND] Failed to emit reversal event', error);
  }
}

function normalizeReversal(event: ActivityEvent): ActivityEvent {
  const joined = String(event.metadata.sourceActivityIds ?? '');
  return { ...event, metadata: { ...event.metadata, sourceActivityIds: joined === '' ? [] : joined.split(',') } as unknown as ActivityEvent['metadata'] };
}

/** Handle direct Phase 2 awards (demo panel/catalog) that bypass module stores. */
function handleXPAward(notification: XPAwardNotification): void {
  try {
    const isStudy = notification.templateId === 'study-session';
    emitActivityEvent({
      type: isStudy ? 'STUDY_SESSION_COMPLETED' : 'XP_EARNED',
      source: notification.path,
      sourceActivityId: notification.activityId,
      xpAmount: notification.amount,
      metadata: {
        kind: isStudy ? 'study-session' : (notification.templateId ?? 'direct-award'),
        templateId: notification.templateId,
        title: notification.title,
        levelBefore: notification.levelBefore,
        levelAfter: notification.levelAfter,
        rankAfter: notification.rankAfterLabel,
      },
    });
    // Level/rank transition notifications for direct awards.
    const notifications = useNotificationsStore.getState();
    if (notification.levelAfter > notification.levelBefore) {
      notifications.addNotifications([{
        playerId: afterPlayerId(), type: 'level-up', category: 'level',
        title: `Level ${notification.levelAfter} reached`, description: notification.title,
        createdAt: new Date().toISOString(), relatedPath: notification.path, relatedQuestId: null, relatedAchievementId: null, route: '/(tabs)/profile',
      }]);
    }
    if (notification.rankAfterLabel !== notification.rankBeforeLabel) {
      notifications.addNotifications([{
        playerId: afterPlayerId(), type: 'rank-up', category: 'level',
        title: `${notification.rankAfterLabel} achieved`, description: notification.title,
        createdAt: new Date().toISOString(), relatedPath: notification.path, relatedQuestId: null, relatedAchievementId: null, route: '/(tabs)/profile',
      }]);
    }
  } catch (error) {
    console.warn('[ASCEND] Failed to handle XP award gamification', error);
  }
}

registerXPAwardHandler(handleXPAward);

/** Generate today's daily + this week's weekly quests (idempotent) and sweep expirations. */
export function ensureQuestsGenerated(): void {
  try {
    if (!useQuestsStore.getState().hasHydrated || !useGamificationStore.getState().hasHydrated) return;
    const player = useProgressionStore.getState().player;
    const enabledPaths = (Object.keys(player.paths) as PathId[]).filter((p) => player.paths[p]?.enabled);
    const pathXP = Object.fromEntries(
      (Object.keys(player.paths) as PathId[]).map((p) => [p, getPathProgress(player, p).totalXP]),
    ) as Record<PathId, number>;
    const core = assembleCore();
    const result = generateQuests(core, {
      playerId: player.id,
      enabledPaths,
      pathXP,
      todayKey: toDateKey(new Date()),
      nowISO: new Date().toISOString(),
    });
    if (result.added.length === 0 && result.expired.length === 0 && result.unlocked.length === 0) return;
    persistCore(result.core);
    const notifications = useNotificationsStore.getState();
    for (const q of result.expired) {
      notifications.addNotifications([{
        playerId: player.id, type: 'quest-expired', category: 'quest',
        title: 'Quest expired', description: `“${q.title}” ended before completion. No XP was lost from your earned rewards.`,
        createdAt: new Date().toISOString(), relatedPath: q.pathId, relatedQuestId: q.id, relatedAchievementId: null, route: '/quests',
      }]);
    }
    for (const q of result.unlocked) {
      notifications.addNotifications([{
        playerId: player.id, type: 'system', category: 'quest',
        title: 'New milestone quest', description: `“${q.title}” is now available.`,
        createdAt: new Date().toISOString(), relatedPath: q.pathId, relatedQuestId: q.id, relatedAchievementId: null, route: '/quests',
      }]);
    }
  } catch (error) {
    console.warn('[ASCEND] Quest generation failed', error);
  }
}

/** Claim a completed quest reward exactly once through the Phase 2 engine. */
export function claimQuestReward(questId: string): { ok: boolean; error: string | null } {
  const core = assembleCore();
  const quest = core.quests.find((q) => q.id === questId);
  const result = claimQuest(core, questId, new Date().toISOString());
  if ('error' in result) return { ok: false, error: result.error };
  const paid = awardReward(result.reward);
  if (!paid) {
    // Engine rejected (e.g. duplicate): only persist the claim if the reward was already paid once.
    const txs = useProgressionStore.getState().transactions;
    const alreadyPaid = txs.some((t) => t.activityId === result.reward.activityId && t.type === 'earned' && t.status === 'posted');
    if (!alreadyPaid) return { ok: false, error: 'Reward could not be awarded. Please try again.' };
  }
  persistCore(result.core);
  useNotificationsStore.getState().addNotifications([{
    playerId: afterPlayerId(), type: 'xp-earned', category: 'xp',
    title: `Quest claimed: +${result.reward.amount} XP`, description: result.quest.title,
    createdAt: new Date().toISOString(), relatedPath: result.reward.path, relatedQuestId: questId, relatedAchievementId: null, route: '/quests',
  }]);
  // Re-evaluate unlocks that depend on QUESTS_CLAIMED.
  const synthetic = createActivityEvent({
    playerId: afterPlayerId(), type: 'XP_EARNED', source: result.reward.path,
    sourceActivityId: `quest-claim:${questId}`, localDate: toDateKey(new Date()), metadata: { xpAmount: 0, internal: 'quest-claimed' },
  });
  processAndApply(synthetic);
  void quest;
  return { ok: true, error: null };
}

export function activeQuests(): Quest[] {
  return useQuestsStore.getState().quests.filter((q) => q.status === 'AVAILABLE' || q.status === 'ACTIVE' || q.status === 'LOCKED');
}

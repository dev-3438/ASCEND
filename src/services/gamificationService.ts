import type {
  AchievementUnlock, ActivityEvent, ActivityEventType, AppNotification, GamificationCelebration,
  MilestoneUnlock, NotificationType, ObjectiveType, Quest, QuestDifficulty, QuestStatus,
  RewardIntent, StreakState,
} from '@/types/gamification';
import type { PathId } from '@/types/progression';
import {
  ACHIEVEMENT_DEFINITIONS, DAILY_TEMPLATES, EVENT_OBJECTIVE, GAMIFICATION_SCHEMA_VERSION,
  MAX_ACTIVE_PERSONAL_QUESTS, MILESTONE_DEFINITIONS, MILESTONE_QUEST_TEMPLATES,
  PERSONAL_QUEST_REWARDS, STREAK_MILESTONES, WEEKLY_TEMPLATES, WEEK_START_DAY,
  achievementUnlockActivityId, eventContribution, milestoneActivityId, questRewardActivityId,
  type QuestTemplate,
} from '@/constants/gamification';
import { addDaysToKey, toDateKey } from '@/utils/dates';
import { createId } from '@/utils/id';

/* ---------------- Core state ---------------- */

export interface GamificationCore {
  quests: Quest[];
  processedEventIds: string[];
  processedSourceKeys: string[];
  counters: Record<string, number>;
  streak: StreakState;
  achievementUnlocks: AchievementUnlock[];
  milestoneUnlocks: MilestoneUnlock[];
}

export function emptyGamificationCore(): GamificationCore {
  return {
    quests: [],
    processedEventIds: [],
    processedSourceKeys: [],
    counters: {},
    streak: { currentStreak: 0, longestStreak: 0, lastActiveDateKey: null, activeDays: [], awardedMilestones: [] },
    achievementUnlocks: [],
    milestoneUnlocks: [],
  };
}

export interface ProcessContext {
  /** Global level after the award that produced this event (for level conditions). */
  globalLevel: number;
  playerId: string;
  nowISO: string;
}

export interface ProcessResult {
  core: GamificationCore;
  /** True when the event was a duplicate/no-op. */
  duplicate: boolean;
  rewards: RewardIntent[];
  notifications: Omit<AppNotification, 'id' | 'read' | 'schemaVersion'>[];
  celebrations: GamificationCelebration[];
  completedQuestIds: string[];
}

/* ---------------- Event creation ---------------- */

export function createActivityEvent(input: {
  playerId: string;
  type: ActivityEventType;
  source: PathId | 'system';
  sourceActivityId: string;
  timestamp?: string;
  localDate?: string;
  metadata?: Record<string, string | number | boolean | null>;
}): ActivityEvent {
  const ts = input.timestamp ?? new Date().toISOString();
  return {
    id: createId('evt'),
    playerId: input.playerId,
    type: input.type,
    source: input.source,
    sourceActivityId: input.sourceActivityId,
    timestamp: ts,
    localDate: input.localDate ?? toDateKey(new Date(ts)),
    metadata: input.metadata ?? {},
    status: 'pending',
    schemaVersion: GAMIFICATION_SCHEMA_VERSION,
  };
}

/* ---------------- Streak (local calendar days) ---------------- */

export function applyStreakActivity(streak: StreakState, localDate: string): { streak: StreakState; reachedMilestone: number | null } {
  const last = streak.lastActiveDateKey;
  let current: number;
  if (last === localDate) {
    current = Math.max(streak.currentStreak, 1);
  } else if (last !== null && last === addDaysToKey(localDate, -1)) {
    current = streak.currentStreak + 1;
  } else {
    current = 1;
  }
  const reached = STREAK_MILESTONES.includes(current) && !streak.awardedMilestones.includes(current) ? current : null;
  const activeDays = streak.activeDays.includes(localDate) ? streak.activeDays : [...streak.activeDays, localDate].slice(-400);
  return {
    streak: {
      currentStreak: current,
      longestStreak: Math.max(streak.longestStreak, current),
      lastActiveDateKey: localDate,
      activeDays,
      awardedMilestones: reached !== null ? [...streak.awardedMilestones, reached] : streak.awardedMilestones,
    },
    reachedMilestone: reached,
  };
}

export function currentStreakOn(streak: StreakState, todayKey: string): number {
  if (streak.lastActiveDateKey === todayKey) return streak.currentStreak;
  // Streak survives until a full day is missed; yesterday still counts as current this morning.
  if (streak.lastActiveDateKey === addDaysToKey(todayKey, -1)) return streak.currentStreak;
  return streak.lastActiveDateKey === null ? 0 : 0;
}

/* ---------------- Quest helpers ---------------- */

const VALID_TRANSITIONS: Record<QuestStatus, readonly QuestStatus[]> = {
  LOCKED: ['AVAILABLE', 'CANCELLED', 'EXPIRED'],
  AVAILABLE: ['ACTIVE', 'COMPLETED', 'EXPIRED', 'CANCELLED'],
  ACTIVE: ['COMPLETED', 'EXPIRED', 'CANCELLED'],
  COMPLETED: ['CLAIMED', 'EXPIRED'],
  CLAIMED: [],
  EXPIRED: [],
  CANCELLED: [],
};

export function canTransitionQuest(from: QuestStatus, to: QuestStatus): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

export function questProgressLabel(quest: Quest): string {
  return `${Math.min(quest.current, quest.target)} of ${quest.target}`;
}

function makeNotification(
  n: Omit<AppNotification, 'id' | 'read' | 'schemaVersion'>,
): Omit<AppNotification, 'id' | 'read' | 'schemaVersion'> {
  return n;
}

function eventMatchesQuest(quest: Quest, event: ActivityEvent): { matches: boolean; amount: number } {
  if (event.type === 'ACTIVITY_REVERSED') return { matches: false, amount: 0 };
  // Path-bound quests only count events from their own path.
  if (quest.pathId && event.source !== quest.pathId) return { matches: false, amount: 0 };
  if (quest.metadata?.paused === '1') return { matches: false, amount: 0 };
  if (quest.objectiveType === 'REACH_LEVEL' || quest.objectiveType === 'REACH_STREAK') {
    return { matches: false, amount: 0 }; // evaluated from context snapshot instead
  }
  const mapped = EVENT_OBJECTIVE[event.type];
  if (quest.objectiveType === 'COUNT_ACTIVITIES') {
    // Kind-filtered counters: event metadata.kind must match when a filter is set.
    const kind = quest.objectiveFilter?.kind;
    if (kind) return { matches: event.metadata.kind === kind || kindForEvent(event.type) === kind, amount: 1 };
    return { matches: mapped === undefined, amount: 1 };
  }
  if (mapped !== quest.objectiveType) return { matches: false, amount: 0 };
  if (quest.objectiveFilter?.difficulty) {
    if (event.metadata.difficulty !== quest.objectiveFilter.difficulty) return { matches: false, amount: 0 };
  }
  if (quest.objectiveFilter?.scope) {
    if (event.metadata.scope !== quest.objectiveFilter.scope) return { matches: false, amount: 0 };
  }
  if (quest.objectiveFilter?.kind) {
    if (event.metadata.kind !== quest.objectiveFilter.kind && kindForEvent(event.type) !== quest.objectiveFilter.kind) {
      return { matches: false, amount: 0 };
    }
  }
  return { matches: true, amount: eventContribution(event) };
}

export function kindForEvent(type: ActivityEventType): string | null {
  switch (type) {
    case 'ACADEMIC_SUBJECT_CREATED': return 'subject-created';
    case 'ACADEMIC_MARKS_FINALIZED': return 'marks-finalized';
    case 'DSA_PRACTICE_SESSION_COMPLETED': return 'dsa-session';
    case 'STUDY_SESSION_COMPLETED': return 'study-session';
    case 'GATE_REVISION_COMPLETED': return 'revision';
    case 'GATE_TOPIC_LEARNING_STARTED': return 'topic-learning';
    default: return null;
  }
}

function conditionMet(
  condition: { kind: string; key?: string; target: number },
  counters: Record<string, number>,
  ctx: ProcessContext,
  streak: StreakState,
): boolean {
  if (condition.kind === 'counter') return (counters[condition.key ?? ''] ?? 0) >= condition.target;
  if (condition.kind === 'level') return ctx.globalLevel >= condition.target;
  if (condition.kind === 'streak') return streak.longestStreak >= condition.target;
  return false;
}

/* ---------------- Core processor (pure, idempotent) ---------------- */

export function processGamificationEvent(core: GamificationCore, event: ActivityEvent, ctx: ProcessContext): ProcessResult {
  const notifications: ProcessResult['notifications'] = [];
  const celebrations: GamificationCelebration[] = [];
  const rewards: RewardIntent[] = ops0();
  const completedQuestIds: string[] = [];

  const sourceKey = `${event.type}:${event.sourceActivityId}`;
  if (core.processedEventIds.includes(event.id) || core.processedSourceKeys.includes(sourceKey)) {
    return { core, duplicate: true, rewards, notifications, celebrations, completedQuestIds };
  }

  const counters = { ...core.counters };
  let streak = core.streak;
  let quests = core.quests;
  let achievementUnlocks = core.achievementUnlocks;
  let milestoneUnlocks = core.milestoneUnlocks;

  const bump = (key: string, by = 1) => { counters[key] = (counters[key] ?? 0) + by; };

  if (event.type === 'ACTIVITY_REVERSED') {
    // Undo quest contributions of the reversed source activities; achievements/milestones are
    // never revoked silently (auditable policy) and streak history is preserved.
    const reversedIds = Array.isArray(event.metadata.sourceActivityIds)
      ? (event.metadata.sourceActivityIds as unknown as string[])
      : [String(event.metadata.sourceActivityId ?? event.sourceActivityId)];
    quests = quests.map((q) => {
      if (q.status === 'CLAIMED' || q.status === 'CANCELLED') return q;
      const removed = q.contributions.filter((c) => reversedIds.includes(c.sourceActivityId));
      if (removed.length === 0) return q;
      const lost = removed.reduce((s, c) => s + c.amount, 0);
      const nextStatus: QuestStatus = q.status === 'COMPLETED' ? 'ACTIVE' : q.status;
      return {
        ...q,
        current: Math.max(0, q.current - lost),
        contributions: q.contributions.filter((c) => !reversedIds.includes(c.sourceActivityId)),
        status: nextStatus,
        completionDate: nextStatus === 'ACTIVE' ? null : q.completionDate,
      };
    });
    const xpBack = Number(event.metadata.xpAmount ?? 0);
    if (xpBack > 0) bump('XP_EARNED_TOTAL', -xpBack);
    bump(event.type);
  } else {
    bump(event.type);
    if (event.type === 'DSA_PROBLEM_SOLVED' && event.metadata.difficulty === 'hard') bump('DSA_PROBLEM_SOLVED_HARD');
    if (event.type === 'ACHIEVEMENT_ADDED' && event.metadata.category === 'Projects') bump('ACHIEVEMENT_ADDED_PROJECT');
    const xpAmount = Number(event.metadata.xpAmount ?? 0);
    if (xpAmount > 0) bump('XP_EARNED_TOTAL', xpAmount);
    const levelBefore = Number(event.metadata.levelBefore ?? 0);
    const levelAfter = Number(event.metadata.levelAfter ?? ctx.globalLevel);
    if (levelAfter > levelBefore && levelBefore > 0) bump('LEVEL_UPS', levelAfter - levelBefore);

    // Streak: every qualifying activity event counts; same local day counts once.
    const streakResult = applyStreakActivity(streak, event.localDate);
    streak = streakResult.streak;
    if (streakResult.reachedMilestone !== null) {
      notifications.push(makeNotification({
        playerId: ctx.playerId, type: 'streak-milestone', category: 'streak',
        title: `${streakResult.reachedMilestone}-day streak`, description: `You have been active for ${streakResult.reachedMilestone} consecutive days. Keep going — every day counts, and a missed day never erases progress.`,
        createdAt: event.timestamp, relatedPath: null, relatedQuestId: null, relatedAchievementId: null, route: '/(tabs)/progress',
      }));
      celebrations.push({ kind: 'streak-milestone', id: `streak-${streakResult.reachedMilestone}-${event.localDate}`, title: `${streakResult.reachedMilestone}-day streak`, description: 'Consistency milestone reached.', pathId: null });
    }

    // Quests: each event contributes at most once per quest (linked source id dedupe).
    quests = quests.map((q) => {
      if (q.status === 'CLAIMED' || q.status === 'CANCELLED' || q.status === 'EXPIRED' || q.status === 'COMPLETED') return q;
      if (q.metadata?.paused === '1') return q;
      let next = q;
      if (next.status === 'LOCKED') return next;
      const { matches, amount } = eventMatchesQuest(next, event);
      if (matches && amount > 0 && !next.contributions.some((c) => c.sourceActivityId === event.sourceActivityId)) {
        next = {
          ...next,
          current: Math.min(next.target, next.current + amount),
          contributions: [...next.contributions, { sourceActivityId: event.sourceActivityId, amount }],
          status: next.status === 'AVAILABLE' ? 'ACTIVE' : next.status,
        };
      }
      // Contextual objectives evaluated from the post-event snapshot.
      if (next.objectiveType === 'REACH_LEVEL' && ctx.globalLevel >= next.target && next.current < next.target) {
        next = { ...next, current: next.target, status: next.status === 'AVAILABLE' ? 'ACTIVE' : next.status };
      }
      if (next.objectiveType === 'REACH_STREAK' && streak.currentStreak >= next.target && next.current < next.target) {
        next = { ...next, current: next.target, status: next.status === 'AVAILABLE' ? 'ACTIVE' : next.status };
      }
      if (next.current >= next.target && next.status !== 'COMPLETED' && canTransitionQuest(next.status, 'COMPLETED')) {
        completedQuestIds.push(next.id);
        notifications.push(makeNotification({
          playerId: ctx.playerId, type: 'quest-completed', category: 'quest',
          title: 'Quest complete', description: `“${next.title}” is ready to claim (+${next.xpReward} XP).`,
          createdAt: event.timestamp, relatedPath: next.pathId, relatedQuestId: next.id, relatedAchievementId: null, route: '/quests',
        }));
        celebrations.push({ kind: 'quest-completed', id: next.id, title: next.title, description: `+${next.xpReward} XP ready to claim`, pathId: next.pathId });
        return { ...next, status: 'COMPLETED' as QuestStatus, completionDate: event.timestamp };
      }
      return next;
    });

    // Achievements (unlock once; system-derived from recorded events => VERIFIED by the app's own records).
    for (const def of ACHIEVEMENT_DEFINITIONS) {
      if (!def.active) continue;
      if (achievementUnlocks.some((u) => u.achievementId === def.id)) continue;
      if (!conditionMet(def.condition, counters, ctx, streak)) continue;
      achievementUnlocks = [...achievementUnlocks, { achievementId: def.id, playerId: ctx.playerId, unlockedAt: event.timestamp, rewardXP: def.rewardXP, verification: 'VERIFIED' }];
      rewards.push({ activityId: achievementUnlockActivityId(def.id), path: def.pathId ?? 'achievements', amount: def.rewardXP, activityTitle: `Achievement unlocked: ${def.name}`, description: def.description });
      notifications.push(makeNotification({
        playerId: ctx.playerId, type: 'achievement-unlocked', category: 'achievement',
        title: 'Achievement unlocked', description: `${def.name} — ${def.description} (+${def.rewardXP} XP)`,
        createdAt: event.timestamp, relatedPath: def.pathId, relatedQuestId: null, relatedAchievementId: def.id, route: '/(tabs)/awards',
      }));
      celebrations.push({ kind: 'achievement-unlocked', id: def.id, title: def.name, description: def.description, pathId: def.pathId, rarity: def.rarity });
    }

    // Milestones (unlock once).
    for (const def of MILESTONE_DEFINITIONS) {
      if (milestoneUnlocks.some((u) => u.milestoneId === def.id)) continue;
      if (!conditionMet(def.condition, counters, ctx, streak)) continue;
      milestoneUnlocks = [...milestoneUnlocks, { milestoneId: def.id, playerId: ctx.playerId, unlockedAt: event.timestamp, rewardXP: def.rewardXP }];
      rewards.push({ activityId: milestoneActivityId(def.id), path: def.pathId ?? 'achievements', amount: def.rewardXP, activityTitle: `Milestone reached: ${def.name}`, description: def.description });
      notifications.push(makeNotification({
        playerId: ctx.playerId, type: 'milestone-unlocked', category: 'milestone',
        title: 'Milestone reached', description: `${def.name} (+${def.rewardXP} XP)`,
        createdAt: event.timestamp, relatedPath: def.pathId, relatedQuestId: null, relatedAchievementId: null, route: '/(tabs)/progress',
      }));
      celebrations.push({ kind: 'milestone-unlocked', id: def.id, title: def.name, description: def.description, pathId: def.pathId });
    }
  }

  return {
    core: {
      quests,
      processedEventIds: [...core.processedEventIds, event.id].slice(-3000),
      processedSourceKeys: [...core.processedSourceKeys, sourceKey].slice(-5000),
      counters,
      streak,
      achievementUnlocks,
      milestoneUnlocks,
    },
    duplicate: false,
    rewards,
    notifications,
    celebrations,
    completedQuestIds,
  };
}

function ops0(): RewardIntent[] { return []; }

/** Claim a completed quest: returns the reward intent, or null with a reason. */
export function claimQuest(core: GamificationCore, questId: string, nowISO: string): { core: GamificationCore; reward: RewardIntent; quest: Quest } | { core: GamificationCore; error: string } {
  const quest = core.quests.find((q) => q.id === questId);
  if (!quest) return { core, error: 'Quest not found.' };
  if (quest.status === 'CLAIMED' || quest.rewardClaimed) return { core, error: 'This reward was already claimed.' };
  if (quest.status === 'EXPIRED') return { core, error: 'This quest has expired and can no longer be claimed.' };
  if (quest.status === 'CANCELLED') return { core, error: 'This quest was cancelled.' };
  if (quest.status !== 'COMPLETED') return { core, error: 'Quest objective not reached yet.' };
  if (quest.expirationDate && quest.expirationDate < nowISO) return { core, error: 'This quest has expired.' };
  if (!canTransitionQuest('COMPLETED', 'CLAIMED')) return { core, error: 'Invalid quest state.' };
  const claimed: Quest = { ...quest, status: 'CLAIMED', claimDate: nowISO, rewardClaimed: true };
  const counters = { ...core.counters, QUESTS_CLAIMED: (core.counters.QUESTS_CLAIMED ?? 0) + 1 };
  return {
    core: { ...core, quests: core.quests.map((q) => (q.id === questId ? claimed : q)), counters },
    reward: { activityId: questRewardActivityId(quest.id), path: quest.pathId ?? 'achievements', amount: quest.xpReward, activityTitle: `Quest reward: ${quest.title}`, description: quest.description },
    quest: claimed,
  };
}

/* ---------------- Generation ---------------- */

export function dateOrdinal(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) / 86400000);
}

export function weekStartKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
  const dow = date.getDay();
  const diff = (dow - WEEK_START_DAY + 7) % 7;
  date.setDate(date.getDate() - diff);
  return toDateKey(date);
}

function endOfDayISO(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 23, 59, 59).toISOString();
}

function buildQuest(
  playerId: string,
  category: Quest['category'],
  pathId: PathId | null,
  t: QuestTemplate,
  generationKey: string,
  startISO: string,
  expirationDate: string | null,
  status: QuestStatus,
): Quest {
  return {
    id: createId('quest'),
    playerId,
    title: t.title,
    description: t.description,
    category,
    pathId,
    objectiveType: t.objectiveType,
    objectiveFilter: t.objectiveFilter,
    target: t.target,
    current: 0,
    xpReward: t.xpReward,
    difficulty: t.difficulty,
    status,
    createdAt: startISO,
    startDate: startISO,
    expirationDate,
    completionDate: null,
    claimDate: null,
    repeatability: category === 'daily' ? 'daily' : category === 'weekly' ? 'weekly' : 'once',
    isSystemGenerated: category !== 'personal',
    rewardClaimed: false,
    contributions: [],
    generationKey,
    schemaVersion: GAMIFICATION_SCHEMA_VERSION,
  };
}

export interface GenerationInput {
  playerId: string;
  enabledPaths: readonly PathId[];
  pathXP: Record<PathId, number>;
  todayKey: string;
  nowISO: string;
}

/** Idempotent generation: daily (one per enabled path), weekly (one per enabled path), milestone quests (once). */
export function generateQuests(core: GamificationCore, input: GenerationInput): { core: GamificationCore; added: Quest[]; expired: Quest[]; unlocked: Quest[] } {
  const existingKeys = new Set(core.quests.map((q) => q.generationKey).filter(Boolean) as string[]);
  const added: Quest[] = [];
  const ordinal = dateOrdinal(input.todayKey);
  const monday = weekStartKey(input.todayKey);
  const weekOrdinal = dateOrdinal(monday);

  for (const pathId of input.enabledPaths) {
    const dailyKey = `daily:${pathId}:${input.todayKey}`;
    if (!existingKeys.has(dailyKey)) {
      const templates = DAILY_TEMPLATES[pathId];
      const t = templates[Math.abs(ordinal) % templates.length];
      added.push(buildQuest(input.playerId, 'daily', pathId, t, dailyKey, input.nowISO, endOfDayISO(input.todayKey), 'AVAILABLE'));
    }
    const weeklyKey = `weekly:${pathId}:${monday}`;
    if (!existingKeys.has(weeklyKey)) {
      const templates = WEEKLY_TEMPLATES[pathId];
      const t = templates[Math.abs(weekOrdinal) % templates.length];
      added.push(buildQuest(input.playerId, 'weekly', pathId, t, weeklyKey, input.nowISO, endOfDayISO(addDaysToKey(monday, 6)), 'AVAILABLE'));
    }
  }

  for (const t of MILESTONE_QUEST_TEMPLATES) {
    const key = `milestone:${t.key}`;
    if (existingKeys.has(key)) continue;
    if (!input.enabledPaths.includes(t.pathId) && t.unlockPathXP > 0) continue;
    const status: QuestStatus = (input.pathXP[t.pathId] ?? 0) >= t.unlockPathXP ? 'AVAILABLE' : 'LOCKED';
    added.push(buildQuest(input.playerId, 'milestone', t.pathId, t, key, input.nowISO, null, status));
  }

  // Unlock milestone quests whose path XP threshold is now met.
  const unlocked: Quest[] = [];
  let quests = [...core.quests, ...added];
  quests = quests.map((q) => {
    if (q.status !== 'LOCKED' || q.category !== 'milestone') return q;
    const t = MILESTONE_QUEST_TEMPLATES.find((m) => `milestone:${m.key}` === q.generationKey);
    if (t && (input.pathXP[t.pathId] ?? 0) >= t.unlockPathXP && input.enabledPaths.includes(t.pathId)) {
      const next = { ...q, status: 'AVAILABLE' as QuestStatus };
      unlocked.push(next);
      return next;
    }
    return q;
  });

  // Expiration sweep (daily/weekly only; personal/milestone quests never auto-expire here).
  const expired: Quest[] = [];
  quests = quests.map((q) => {
    if ((q.status === 'AVAILABLE' || q.status === 'ACTIVE') && q.expirationDate && q.expirationDate < input.nowISO) {
      const next = { ...q, status: 'EXPIRED' as QuestStatus };
      expired.push(next);
      return next;
    }
    return q;
  });

  return { core: { ...core, quests }, added, expired, unlocked };
}

/* ---------------- Personal quests ---------------- */

export interface PersonalQuestInput {
  title: string;
  description: string;
  objectiveType: ObjectiveType;
  objectiveFilter: Record<string, string> | null;
  target: number;
  difficulty: QuestDifficulty;
  pathId: PathId | null;
}

export function validatePersonalQuestInput(input: PersonalQuestInput): string | null {
  if (input.title.trim() === '') return 'Give your quest a title.';
  if (input.objectiveType === 'REACH_LEVEL' || input.objectiveType === 'REACH_STREAK') {
    if (input.target < 1 || input.target > 365) return 'Target must be between 1 and 365.';
  } else if (input.objectiveType === 'EARN_XP') {
    if (input.target < 10 || input.target > 100000) return 'XP target must be between 10 and 100,000.';
  } else if (input.target < 1 || input.target > 1000) {
    return 'Target must be between 1 and 1,000.';
  }
  return null;
}

export function createPersonalQuest(core: GamificationCore, playerId: string, input: PersonalQuestInput, nowISO: string): { quest: Quest } | { error: string } {
  const validation = validatePersonalQuestInput(input);
  if (validation) return { error: validation };
  const activePersonal = core.quests.filter((q) => q.category === 'personal' && (q.status === 'AVAILABLE' || q.status === 'ACTIVE' || q.status === 'LOCKED')).length;
  if (activePersonal >= MAX_ACTIVE_PERSONAL_QUESTS) return { error: `You can have at most ${MAX_ACTIVE_PERSONAL_QUESTS} active personal quests. Complete, pause or cancel one first.` };
  // Anti-farm cooldown: one claimed personal quest per objective per local day.
  const today = toDateKey(new Date(nowISO));
  const claimedToday = core.quests.some((q) => q.category === 'personal' && q.objectiveType === input.objectiveType && q.claimDate && toDateKey(new Date(q.claimDate)) === today);
  if (claimedToday) return { error: 'You already claimed a reward for this objective today. New personal quests for it unlock tomorrow.' };
  const quest: Quest = {
    id: createId('quest'),
    playerId,
    title: input.title.trim(),
    description: input.description.trim(),
    category: 'personal',
    pathId: input.pathId,
    objectiveType: input.objectiveType,
    objectiveFilter: input.objectiveFilter,
    target: input.target,
    current: 0,
    xpReward: PERSONAL_QUEST_REWARDS[input.difficulty],
    difficulty: input.difficulty,
    status: 'AVAILABLE',
    createdAt: nowISO,
    startDate: nowISO,
    expirationDate: null,
    completionDate: null,
    claimDate: null,
    repeatability: 'once',
    isSystemGenerated: false,
    rewardClaimed: false,
    contributions: [],
    generationKey: null,
    schemaVersion: GAMIFICATION_SCHEMA_VERSION,
  };
  return { quest };
}

export function notificationTypeFor(category: AppNotification['category']): NotificationType {
  switch (category) {
    case 'xp': return 'xp-earned';
    case 'quest': return 'quest-completed';
    case 'achievement': return 'achievement-unlocked';
    case 'level': return 'level-up';
    case 'streak': return 'streak-milestone';
    case 'milestone': return 'milestone-unlocked';
    default: return 'system';
  }
}

export type { QuestTemplate };

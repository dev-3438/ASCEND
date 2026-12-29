import type { AchievementUnlock, ActivityEvent, AppNotification, MilestoneUnlock, Quest, StreakState } from '@/types/gamification';
import { isRecord } from '@/services/moduleXP';

export const QUESTS_STORAGE_KEY = 'ascend.quests.v1';
export const NOTIFICATIONS_STORAGE_KEY = 'ascend.notifications.v1';
export const GAMIFICATION_STORAGE_KEY = 'ascend.gamification.v1';
const VERSION = 1;

function pack(payload: unknown): string {
  return JSON.stringify({ version: VERSION, savedAt: new Date().toISOString(), payload });
}
function unpack(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== VERSION || !isRecord(parsed.payload)) return null;
    return parsed.payload;
  } catch {
    return null;
  }
}
function entityArray(value: unknown): Record<string, unknown>[] | null {
  if (!Array.isArray(value)) return null;
  return value.every((v) => isRecord(v) && typeof v.id === 'string') ? (value as Record<string, unknown>[]) : null;
}
function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) return null;
  return value as string[];
}

/* Quests */
export function serializeQuestsSnapshot(quests: readonly Quest[]): string {
  return pack({ quests });
}
export function deserializeQuestsSnapshot(raw: string | null): Quest[] | null {
  const payload = unpack(raw);
  if (!payload) return null;
  const quests = entityArray(payload.quests);
  if (!quests) return null;
  return quests as unknown as Quest[];
}

/* Notifications */
export interface NotificationPrefs { xp: boolean; quest: boolean; achievement: boolean; level: boolean; streak: boolean; milestone: boolean; system: boolean }
export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = { xp: true, quest: true, achievement: true, level: true, streak: true, milestone: true, system: true };

export function serializeNotificationsSnapshot(notifications: readonly AppNotification[], prefs: NotificationPrefs): string {
  return pack({ notifications, prefs });
}
export function deserializeNotificationsSnapshot(raw: string | null): { notifications: AppNotification[]; prefs: NotificationPrefs } | null {
  const payload = unpack(raw);
  if (!payload) return null;
  const notifications = entityArray(payload.notifications);
  if (!notifications) return null;
  const prefs = isRecord(payload.prefs) ? { ...DEFAULT_NOTIFICATION_PREFS, ...payload.prefs } : DEFAULT_NOTIFICATION_PREFS;
  return { notifications: notifications as unknown as AppNotification[], prefs: prefs as NotificationPrefs };
}

/* Gamification core (events log, counters, streak, unlocks) */
export interface GamificationSnapshot {
  processedEventIds: string[];
  processedSourceKeys: string[];
  counters: Record<string, number>;
  streak: StreakState;
  achievementUnlocks: AchievementUnlock[];
  milestoneUnlocks: MilestoneUnlock[];
  recentEvents: ActivityEvent[];
}

export function serializeGamificationSnapshot(snap: GamificationSnapshot): string {
  return pack(snap);
}

export function deserializeGamificationSnapshot(raw: string | null): GamificationSnapshot | null {
  const payload = unpack(raw);
  if (!payload) return null;
  const processedEventIds = stringArray(payload.processedEventIds);
  const processedSourceKeys = stringArray(payload.processedSourceKeys);
  const counters = isRecord(payload.counters) ? (payload.counters as Record<string, number>) : null;
  const streak = isRecord(payload.streak) ? (payload.streak as unknown as StreakState) : null;
  const achievementUnlocks = Array.isArray(payload.achievementUnlocks) ? (payload.achievementUnlocks as AchievementUnlock[]) : null;
  const milestoneUnlocks = Array.isArray(payload.milestoneUnlocks) ? (payload.milestoneUnlocks as MilestoneUnlock[]) : null;
  const recentEvents = Array.isArray(payload.recentEvents) ? (payload.recentEvents as ActivityEvent[]) : null;
  if (!processedEventIds || !processedSourceKeys || !counters || !streak || !achievementUnlocks || !milestoneUnlocks || !recentEvents) return null;
  if (typeof streak.currentStreak !== 'number' || !Array.isArray(streak.activeDays)) return null;
  return { processedEventIds, processedSourceKeys, counters, streak, achievementUnlocks, milestoneUnlocks, recentEvents };
}

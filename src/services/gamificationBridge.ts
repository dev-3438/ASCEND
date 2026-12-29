/**
 * Bridge from the Phase 2 progression store to the Phase 4 gamification
 * orchestrator. The progression store notifies about successful direct
 * awards (demo panel / catalog templates) without importing gamification
 * code, avoiding a store -> orchestrator -> store import cycle.
 */
export interface XPAwardNotification {
  activityId: string;
  templateId: string | null;
  title: string;
  path: 'academics' | 'dsa' | 'gate' | 'achievements';
  amount: number;
  levelBefore: number;
  levelAfter: number;
  rankBeforeLabel: string;
  rankAfterLabel: string;
}

type Handler = (notification: XPAwardNotification) => void;

let handler: Handler | null = null;

export function registerXPAwardHandler(next: Handler): void {
  handler = next;
}

export function notifyXPAward(notification: XPAwardNotification): void {
  try {
    handler?.(notification);
  } catch (error) {
    console.warn('[ASCEND] Gamification XP handler failed', error);
  }
}

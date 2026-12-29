import type { PathId } from './progression';

export type QuestCadence = 'daily' | 'weekly' | 'custom';
export type QuestStatus = 'available' | 'in_progress' | 'completed';

export interface Quest {
  id: string;
  title: string;
  description: string;
  cadence: QuestCadence;
  pathId?: PathId;
  status: QuestStatus;
  /** Display-only placeholder in Phase 1. No reward logic is implemented. */
  rewardXpPreview: number;
  progressLabel: string;
}

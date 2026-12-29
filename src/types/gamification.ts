import type { PathId } from '@/types/progression';

export type EventProcessingStatus = 'pending' | 'processed' | 'failed';

export type ActivityEventType =
  | 'ACADEMIC_SUBJECT_CREATED'
  | 'ACADEMIC_SUBJECT_COMPLETED'
  | 'ACADEMIC_MARKS_FINALIZED'
  | 'ACADEMIC_TERM_COMPLETED'
  | 'ACADEMIC_PROFILE_COMPLETED'
  | 'DSA_PROBLEM_SOLVED'
  | 'DSA_PROBLEM_REVISED'
  | 'DSA_CONTEST_COMPLETED'
  | 'DSA_PRACTICE_SESSION_COMPLETED'
  | 'GATE_TOPIC_LEARNING_STARTED'
  | 'GATE_TOPIC_COMPLETED'
  | 'GATE_SUBJECT_COMPLETED'
  | 'GATE_LECTURE_COMPLETED'
  | 'GATE_DPP_COMPLETED'
  | 'GATE_PYQ_COMPLETED'
  | 'GATE_MOCK_COMPLETED'
  | 'GATE_REVISION_COMPLETED'
  | 'ACHIEVEMENT_ADDED'
  | 'STUDY_SESSION_COMPLETED'
  | 'XP_EARNED'
  | 'CUSTOM_VALIDATED_OBJECTIVE'
  | 'ACTIVITY_REVERSED';

export interface ActivityEvent {
  /** Unique event id (idempotency key) */
  id: string;
  playerId: string;
  type: ActivityEventType;
  source: PathId | 'system';
  /** Stable id of the originating activity/reward (dedupe per quest contribution) */
  sourceActivityId: string;
  /** ISO timestamp the activity occurred */
  timestamp: string;
  /** Local calendar date (YYYY-MM-DD) in the player's timezone at emission */
  localDate: string;
  metadata: Record<string, string | number | boolean | null>;
  status: EventProcessingStatus;
  schemaVersion: number;
}

export type QuestCategory = 'daily' | 'weekly' | 'personal' | 'milestone' | 'system';
export type QuestStatus = 'LOCKED' | 'AVAILABLE' | 'ACTIVE' | 'COMPLETED' | 'CLAIMED' | 'EXPIRED' | 'CANCELLED';
export type QuestDifficulty = 'easy' | 'medium' | 'hard';

export type ObjectiveType =
  | 'COUNT_ACTIVITIES'
  | 'COMPLETE_STUDY_SESSIONS'
  | 'SOLVE_DSA_PROBLEMS'
  | 'COMPLETE_SUBJECTS'
  | 'COMPLETE_TOPICS'
  | 'COMPLETE_LECTURES'
  | 'COMPLETE_DPP'
  | 'SOLVE_PYQ'
  | 'COMPLETE_MOCK_TESTS'
  | 'ADD_ACHIEVEMENTS'
  | 'EARN_XP'
  | 'REACH_LEVEL'
  | 'REACH_STREAK'
  | 'CUSTOM_VALIDATED_OBJECTIVE';

export interface QuestContribution {
  sourceActivityId: string;
  amount: number;
}

export interface Quest {
  id: string;
  playerId: string;
  title: string;
  description: string;
  category: QuestCategory;
  pathId: PathId | null;
  objectiveType: ObjectiveType;
  /** Optional event filter, e.g. { difficulty: 'hard' } or { kind: 'marks-finalized' } */
  objectiveFilter: Record<string, string> | null;
  target: number;
  current: number;
  xpReward: number;
  difficulty: QuestDifficulty;
  status: QuestStatus;
  createdAt: string;
  startDate: string;
  expirationDate: string | null;
  completionDate: string | null;
  claimDate: string | null;
  repeatability: 'once' | 'daily' | 'weekly';
  isSystemGenerated: boolean;
  rewardClaimed: boolean;
  contributions: QuestContribution[];
  /** e.g. 'daily:2026-12-29' — generation idempotency key */
  generationKey: string | null;
  metadata?: Record<string, string>;
  schemaVersion: number;
}

export type NotificationType =
  | 'xp-earned'
  | 'quest-completed'
  | 'quest-expired'
  | 'achievement-unlocked'
  | 'level-up'
  | 'rank-up'
  | 'streak-milestone'
  | 'milestone-unlocked'
  | 'system';

export type NotificationCategory = 'xp' | 'quest' | 'achievement' | 'level' | 'streak' | 'milestone' | 'system';

export interface AppNotification {
  id: string;
  playerId: string;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  description: string;
  createdAt: string;
  read: boolean;
  relatedPath: PathId | null;
  relatedQuestId: string | null;
  relatedAchievementId: string | null;
  route: string | null;
  schemaVersion: number;
}

export type SystemAchievementCategory =
  | 'academic' | 'dsa' | 'gate' | 'consistency' | 'productivity' | 'milestones' | 'special';
export type SystemAchievementRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type VerificationState = 'UNVERIFIED' | 'SELF_REPORTED' | 'EVIDENCE_ATTACHED' | 'VERIFIED';

export type UnlockCondition =
  | { kind: 'counter'; key: string; target: number }
  | { kind: 'level'; target: number }
  | { kind: 'streak'; target: number };

export interface AchievementDefinition {
  id: string;
  name: string;
  description: string;
  category: SystemAchievementCategory;
  rarity: SystemAchievementRarity;
  icon: string;
  condition: UnlockCondition;
  pathId: PathId | null;
  rewardXP: number;
  hidden: boolean;
  displayOrder: number;
  active: boolean;
}

export interface AchievementUnlock {
  achievementId: string;
  playerId: string;
  unlockedAt: string;
  rewardXP: number;
  verification: VerificationState;
}

export interface MilestoneDefinition {
  id: string;
  name: string;
  description: string;
  condition: UnlockCondition;
  pathId: PathId | null;
  rewardXP: number;
  displayOrder: number;
}

export interface MilestoneUnlock {
  milestoneId: string;
  playerId: string;
  unlockedAt: string;
  rewardXP: number;
}

export interface StreakState {
  currentStreak: number;
  longestStreak: number;
  lastActiveDateKey: string | null;
  activeDays: string[];
  awardedMilestones: number[];
}

export interface RewardIntent {
  activityId: string;
  path: PathId;
  amount: number;
  activityTitle: string;
  description: string;
}

export interface GamificationCelebration {
  kind: 'quest-completed' | 'achievement-unlocked' | 'streak-milestone' | 'milestone-unlocked';
  id: string;
  title: string;
  description: string;
  pathId: PathId | null;
  rarity?: string;
}

import type { AchievementDefinition, MilestoneDefinition, ObjectiveType, QuestDifficulty } from '@/types/gamification';
import type { PathId } from '@/types/progression';
import type { ActivityEventType } from '@/types/gamification';

export const GAMIFICATION_SCHEMA_VERSION = 1;

/** Reward activity-id builders — stable, entity-scoped, deduped by the Phase 2 engine. */
export const questRewardActivityId = (questId: string) => `quest-reward:${questId}`;
export const achievementUnlockActivityId = (achievementId: string) => `achievement-unlock:${achievementId}`;
export const milestoneActivityId = (milestoneId: string) => `milestone-reward:${milestoneId}`;

/** Personal quests use fixed, controlled reward tiers (anti-farming). */
export const PERSONAL_QUEST_REWARDS: Record<QuestDifficulty, number> = {
  easy: 20,
  medium: 45,
  hard: 90,
};
export const MAX_ACTIVE_PERSONAL_QUESTS = 3;

/** Monday-start weeks (ISO). Generation keys derive from the week's Monday. */
export const WEEK_START_DAY = 1;

/** Event type -> objective it feeds. Unmapped types feed COUNT_ACTIVITIES via kind filter. */
export const EVENT_OBJECTIVE: Partial<Record<ActivityEventType, ObjectiveType>> = {
  ACADEMIC_SUBJECT_COMPLETED: 'COMPLETE_SUBJECTS',
  ACADEMIC_TERM_COMPLETED: 'COMPLETE_SUBJECTS',
  DSA_PROBLEM_SOLVED: 'SOLVE_DSA_PROBLEMS',
  DSA_PRACTICE_SESSION_COMPLETED: 'COMPLETE_STUDY_SESSIONS',
  STUDY_SESSION_COMPLETED: 'COMPLETE_STUDY_SESSIONS',
  GATE_TOPIC_COMPLETED: 'COMPLETE_TOPICS',
  GATE_SUBJECT_COMPLETED: 'COMPLETE_TOPICS',
  GATE_LECTURE_COMPLETED: 'COMPLETE_LECTURES',
  GATE_DPP_COMPLETED: 'COMPLETE_DPP',
  GATE_PYQ_COMPLETED: 'SOLVE_PYQ',
  GATE_MOCK_COMPLETED: 'COMPLETE_MOCK_TESTS',
  ACHIEVEMENT_ADDED: 'ADD_ACHIEVEMENTS',
  XP_EARNED: 'EARN_XP',
  CUSTOM_VALIDATED_OBJECTIVE: 'CUSTOM_VALIDATED_OBJECTIVE',
};

/** Contribution amount an event makes to its objective quest. */
export function eventContribution(event: { type: ActivityEventType; metadata: Record<string, string | number | boolean | null> }): number {
  if (event.type === 'GATE_PYQ_COMPLETED') {
    const attempted = Number(event.metadata.attempted ?? 0);
    return attempted > 0 ? attempted : 1;
  }
  if (event.type === 'XP_EARNED') {
    const xp = Number(event.metadata.xpAmount ?? 0);
    return xp > 0 ? xp : 0;
  }
  return 1;
}

/* ---------------- Daily / weekly generation templates ---------------- */
/* Deterministic rotation by local day number — no arbitrary random rewards. */

export interface QuestTemplate {
  key: string;
  title: string;
  description: string;
  objectiveType: ObjectiveType;
  objectiveFilter: Record<string, string> | null;
  target: number;
  xpReward: number;
  difficulty: QuestDifficulty;
}

export const DAILY_TEMPLATES: Record<PathId, readonly QuestTemplate[]> = {
  academics: [
    { key: 'ac-marks', title: 'Finalize one subject’s marks', description: 'Open a subject, enter its component marks and finalize them.', objectiveType: 'COUNT_ACTIVITIES', objectiveFilter: { kind: 'marks-finalized' }, target: 1, xpReward: 25, difficulty: 'easy' },
    { key: 'ac-subject', title: 'Set up a study subject', description: 'Add a subject you are studying this term.', objectiveType: 'COUNT_ACTIVITIES', objectiveFilter: { kind: 'subject-created' }, target: 1, xpReward: 15, difficulty: 'easy' },
    { key: 'ac-complete', title: 'Complete a subject', description: 'Mark one subject as completed after finishing its work.', objectiveType: 'COMPLETE_SUBJECTS', objectiveFilter: { scope: 'subject' }, target: 1, xpReward: 40, difficulty: 'medium' },
  ],
  dsa: [
    { key: 'dsa-solve2', title: 'Solve 2 DSA problems', description: 'Solve two problems and note the approach you used.', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 2, xpReward: 30, difficulty: 'easy' },
    { key: 'dsa-solve3', title: 'Solve 3 DSA problems', description: 'Solve three problems at any difficulty.', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 3, xpReward: 40, difficulty: 'medium' },
    { key: 'dsa-session', title: 'Complete a practice session', description: 'Log one focused DSA practice session.', objectiveType: 'COMPLETE_STUDY_SESSIONS', objectiveFilter: { kind: 'dsa-session' }, target: 1, xpReward: 20, difficulty: 'easy' },
  ],
  gate: [
    { key: 'gate-lecture', title: 'Complete a GATE lecture', description: 'Finish one lecture and mark it completed.', objectiveType: 'COMPLETE_LECTURES', objectiveFilter: null, target: 1, xpReward: 25, difficulty: 'easy' },
    { key: 'gate-dpp', title: 'Complete a DPP set', description: 'Record one DPP session with questions attempted.', objectiveType: 'COMPLETE_DPP', objectiveFilter: null, target: 1, xpReward: 30, difficulty: 'medium' },
    { key: 'gate-pyq10', title: 'Attempt 10 PYQs', description: 'Attempt at least 10 previous-year questions today.', objectiveType: 'SOLVE_PYQ', objectiveFilter: null, target: 10, xpReward: 35, difficulty: 'medium' },
  ],
  achievements: [
    { key: 'ach-add1', title: 'Record one achievement', description: 'Add a real project, certificate or milestone to your collection.', objectiveType: 'ADD_ACHIEVEMENTS', objectiveFilter: null, target: 1, xpReward: 40, difficulty: 'easy' },
  ],
};

export const WEEKLY_TEMPLATES: Record<PathId, readonly QuestTemplate[]> = {
  academics: [
    { key: 'ac-w-subject', title: 'Complete a subject this week', description: 'Finish one subject’s work and mark it completed.', objectiveType: 'COMPLETE_SUBJECTS', objectiveFilter: { scope: 'subject' }, target: 1, xpReward: 60, difficulty: 'medium' },
    { key: 'ac-w-marks', title: 'Finalize marks for 3 subjects', description: 'Finalize component marks for three subjects this week.', objectiveType: 'COUNT_ACTIVITIES', objectiveFilter: { kind: 'marks-finalized' }, target: 3, xpReward: 55, difficulty: 'medium' },
  ],
  dsa: [
    { key: 'dsa-w-solve10', title: 'Solve 10 DSA problems this week', description: 'Reach ten solved problems before the week ends.', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 10, xpReward: 100, difficulty: 'medium' },
    { key: 'dsa-w-hard2', title: 'Solve 2 hard problems', description: 'Stretch week: solve two hard problems.', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: { difficulty: 'hard' }, target: 2, xpReward: 110, difficulty: 'hard' },
    { key: 'dsa-w-sessions', title: 'Three practice sessions', description: 'Log three focused DSA practice sessions this week.', objectiveType: 'COMPLETE_STUDY_SESSIONS', objectiveFilter: { kind: 'dsa-session' }, target: 3, xpReward: 60, difficulty: 'easy' },
  ],
  gate: [
    { key: 'gate-w-lectures', title: 'Complete 3 GATE lectures', description: 'Finish three lectures this week.', objectiveType: 'COMPLETE_LECTURES', objectiveFilter: null, target: 3, xpReward: 75, difficulty: 'medium' },
    { key: 'gate-w-topics', title: 'Assess 2 GATE topics', description: 'Bring two topics to “assessed” with practice behind them.', objectiveType: 'COMPLETE_TOPICS', objectiveFilter: null, target: 2, xpReward: 80, difficulty: 'medium' },
    { key: 'gate-w-pyq25', title: 'Attempt 25 PYQs this week', description: 'Work through at least 25 previous-year questions.', objectiveType: 'SOLVE_PYQ', objectiveFilter: null, target: 25, xpReward: 90, difficulty: 'hard' },
  ],
  achievements: [
    { key: 'ach-w-add2', title: 'Record 2 achievements this week', description: 'Add two real accomplishments to your collection.', objectiveType: 'ADD_ACHIEVEMENTS', objectiveFilter: null, target: 2, xpReward: 60, difficulty: 'easy' },
  ],
};

/** One-off long-horizon milestone quests (system-generated once). */
export const MILESTONE_QUEST_TEMPLATES: readonly (QuestTemplate & { pathId: PathId; unlockPathXP: number })[] = [
  { key: 'mq-dsa100', pathId: 'dsa', title: 'Solve 100 DSA problems', description: 'A long climb: reach 100 solved problems overall.', objectiveType: 'SOLVE_DSA_PROBLEMS', objectiveFilter: null, target: 100, xpReward: 250, difficulty: 'hard', unlockPathXP: 100 },
  { key: 'mq-gate-subject', pathId: 'gate', title: 'Finish a GATE subject', description: 'Bring every topic of one subject to “assessed”.', objectiveType: 'COMPLETE_TOPICS', objectiveFilter: { scope: 'subject' }, target: 1, xpReward: 150, difficulty: 'hard', unlockPathXP: 100 },
  { key: 'mq-ac-semester', pathId: 'academics', title: 'Complete a semester', description: 'Complete one semester and finalize its result.', objectiveType: 'COMPLETE_SUBJECTS', objectiveFilter: { scope: 'term' }, target: 1, xpReward: 150, difficulty: 'hard', unlockPathXP: 100 },
  { key: 'mq-xp1000', pathId: 'achievements', title: 'Earn 1,000 quest XP', description: 'Earn 1,000 XP through any quests (counted from quest activity).', objectiveType: 'EARN_XP', objectiveFilter: null, target: 1000, xpReward: 200, difficulty: 'hard', unlockPathXP: 0 },
];

/* ---------------- Achievement definitions ---------------- */

export const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = [
  { id: 'ach-first-problem', name: 'First Solve', description: 'Solve your first DSA problem.', category: 'dsa', rarity: 'common', icon: 'code', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 1 }, pathId: 'dsa', rewardXP: 20, hidden: false, displayOrder: 10, active: true },
  { id: 'ach-problems-10', name: 'Warming Up', description: 'Solve 10 DSA problems.', category: 'dsa', rarity: 'uncommon', icon: 'code', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 10 }, pathId: 'dsa', rewardXP: 40, hidden: false, displayOrder: 11, active: true },
  { id: 'ach-problems-50', name: 'Pattern Hunter', description: 'Solve 50 DSA problems.', category: 'dsa', rarity: 'rare', icon: 'target', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 50 }, pathId: 'dsa', rewardXP: 100, hidden: false, displayOrder: 12, active: true },
  { id: 'ach-problems-100', name: 'Algorithm Adept', description: 'Solve 100 DSA problems.', category: 'dsa', rarity: 'epic', icon: 'medal', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 100 }, pathId: 'dsa', rewardXP: 200, hidden: true, displayOrder: 13, active: true },
  { id: 'ach-first-hard', name: 'Hard Breakthrough', description: 'Solve your first hard DSA problem.', category: 'dsa', rarity: 'rare', icon: 'zap', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED_HARD', target: 1 }, pathId: 'dsa', rewardXP: 60, hidden: false, displayOrder: 14, active: true },
  { id: 'ach-first-subject', name: 'Course Cleared', description: 'Complete your first academic subject.', category: 'academic', rarity: 'common', icon: 'book', condition: { kind: 'counter', key: 'ACADEMIC_SUBJECT_COMPLETED', target: 1 }, pathId: 'academics', rewardXP: 30, hidden: false, displayOrder: 20, active: true },
  { id: 'ach-first-semester', name: 'Semester Conquered', description: 'Complete your first semester.', category: 'academic', rarity: 'rare', icon: 'book', condition: { kind: 'counter', key: 'ACADEMIC_TERM_COMPLETED', target: 1 }, pathId: 'academics', rewardXP: 80, hidden: false, displayOrder: 21, active: true },
  { id: 'ach-first-lecture', name: 'Lecture Logged', description: 'Complete your first GATE lecture.', category: 'gate', rarity: 'common', icon: 'gate', condition: { kind: 'counter', key: 'GATE_LECTURE_COMPLETED', target: 1 }, pathId: 'gate', rewardXP: 20, hidden: false, displayOrder: 30, active: true },
  { id: 'ach-first-topic', name: 'Topic Assessed', description: 'Bring your first GATE topic to “assessed”.', category: 'gate', rarity: 'uncommon', icon: 'target', condition: { kind: 'counter', key: 'GATE_TOPIC_COMPLETED', target: 1 }, pathId: 'gate', rewardXP: 40, hidden: false, displayOrder: 31, active: true },
  { id: 'ach-first-mock', name: 'Mock Pioneer', description: 'Record your first GATE mock test.', category: 'gate', rarity: 'uncommon', icon: 'chart', condition: { kind: 'counter', key: 'GATE_MOCK_COMPLETED', target: 1 }, pathId: 'gate', rewardXP: 40, hidden: false, displayOrder: 32, active: true },
  { id: 'ach-first-pyq', name: 'PYQ Steps', description: 'Complete your first GATE PYQ session.', category: 'gate', rarity: 'common', icon: 'clock', condition: { kind: 'counter', key: 'GATE_PYQ_COMPLETED', target: 1 }, pathId: 'gate', rewardXP: 25, hidden: false, displayOrder: 33, active: true },
  { id: 'ach-first-recorded', name: 'In Real Life', description: 'Add your first real achievement record.', category: 'special', rarity: 'common', icon: 'trophy', condition: { kind: 'counter', key: 'ACHIEVEMENT_ADDED', target: 1 }, pathId: 'achievements', rewardXP: 30, hidden: false, displayOrder: 40, active: true },
  { id: 'ach-project-first', name: 'Builder', description: 'Record a project achievement.', category: 'productivity', rarity: 'uncommon', icon: 'trophy', condition: { kind: 'counter', key: 'ACHIEVEMENT_ADDED_PROJECT', target: 1 }, pathId: 'achievements', rewardXP: 40, hidden: false, displayOrder: 41, active: true },
  { id: 'ach-streak-7', name: 'Seven-Day Flame', description: 'Reach a 7-day activity streak.', category: 'consistency', rarity: 'rare', icon: 'zap', condition: { kind: 'streak', target: 7 }, pathId: null, rewardXP: 60, hidden: false, displayOrder: 50, active: true },
  { id: 'ach-streak-30', name: 'Unbroken Month', description: 'Reach a 30-day activity streak.', category: 'consistency', rarity: 'epic', icon: 'medal', condition: { kind: 'streak', target: 30 }, pathId: null, rewardXP: 150, hidden: true, displayOrder: 51, active: true },
  { id: 'ach-level-5', name: 'Level 5 Ascendant', description: 'Reach global Level 5.', category: 'milestones', rarity: 'uncommon', icon: 'zap', condition: { kind: 'level', target: 5 }, pathId: null, rewardXP: 50, hidden: false, displayOrder: 60, active: true },
  { id: 'ach-level-10', name: 'Double Digits', description: 'Reach global Level 10.', category: 'milestones', rarity: 'rare', icon: 'medal', condition: { kind: 'level', target: 10 }, pathId: null, rewardXP: 100, hidden: false, displayOrder: 61, active: true },
  { id: 'ach-first-levelup', name: 'First Ascent', description: 'Level up for the first time.', category: 'milestones', rarity: 'common', icon: 'zap', condition: { kind: 'counter', key: 'LEVEL_UPS', target: 1 }, pathId: null, rewardXP: 25, hidden: false, displayOrder: 62, active: true },
  { id: 'ach-first-quest', name: 'Quest Claimed', description: 'Claim your first quest reward.', category: 'productivity', rarity: 'common', icon: 'target', condition: { kind: 'counter', key: 'QUESTS_CLAIMED', target: 1 }, pathId: null, rewardXP: 30, hidden: false, displayOrder: 70, active: true },
  { id: 'ach-xp-1000', name: 'Thousand Steps', description: 'Earn 1,000 XP from recorded activities.', category: 'milestones', rarity: 'epic', icon: 'trophy', condition: { kind: 'counter', key: 'XP_EARNED_TOTAL', target: 1000 }, pathId: null, rewardXP: 120, hidden: true, displayOrder: 63, active: true },
];

/* ---------------- Milestones ---------------- */

export const MILESTONE_DEFINITIONS: readonly MilestoneDefinition[] = [
  { id: 'ms-global-level-5', name: 'Global Level 5', description: 'Reach global Level 5.', condition: { kind: 'level', target: 5 }, pathId: null, rewardXP: 50, displayOrder: 10 },
  { id: 'ms-global-level-10', name: 'Global Level 10', description: 'Reach global Level 10.', condition: { kind: 'level', target: 10 }, pathId: null, rewardXP: 100, displayOrder: 11 },
  { id: 'ms-global-level-20', name: 'Global Level 20', description: 'Reach global Level 20.', condition: { kind: 'level', target: 20 }, pathId: null, rewardXP: 250, displayOrder: 12 },
  { id: 'ms-ac-subject-1', name: 'First Subject Complete', description: 'Complete your first academic subject.', condition: { kind: 'counter', key: 'ACADEMIC_SUBJECT_COMPLETED', target: 1 }, pathId: 'academics', rewardXP: 30, displayOrder: 20 },
  { id: 'ms-ac-semester-1', name: 'First Semester Complete', description: 'Complete your first semester.', condition: { kind: 'counter', key: 'ACADEMIC_TERM_COMPLETED', target: 1 }, pathId: 'academics', rewardXP: 80, displayOrder: 21 },
  { id: 'ms-dsa-50', name: '50 Problems Solved', description: 'Solve 50 DSA problems.', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 50 }, pathId: 'dsa', rewardXP: 100, displayOrder: 30 },
  { id: 'ms-dsa-100', name: '100 Problems Solved', description: 'Solve 100 DSA problems.', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 100 }, pathId: 'dsa', rewardXP: 200, displayOrder: 31 },
  { id: 'ms-dsa-250', name: '250 Problems Solved', description: 'Solve 250 DSA problems.', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 250 }, pathId: 'dsa', rewardXP: 400, displayOrder: 32 },
  { id: 'ms-dsa-500', name: '500 Problems Solved', description: 'Solve 500 DSA problems.', condition: { kind: 'counter', key: 'DSA_PROBLEM_SOLVED', target: 500 }, pathId: 'dsa', rewardXP: 800, displayOrder: 33 },
  { id: 'ms-gate-subject-1', name: 'First GATE Subject Finished', description: 'Bring every topic of a GATE subject to assessed.', condition: { kind: 'counter', key: 'GATE_SUBJECT_COMPLETED', target: 1 }, pathId: 'gate', rewardXP: 100, displayOrder: 40 },
  { id: 'ms-gate-topic-10', name: '10 Topics Assessed', description: 'Bring 10 GATE topics to assessed.', condition: { kind: 'counter', key: 'GATE_TOPIC_COMPLETED', target: 10 }, pathId: 'gate', rewardXP: 100, displayOrder: 41 },
  { id: 'ms-xp-10000', name: '10,000 XP Journey', description: 'Earn 10,000 XP from recorded activities.', condition: { kind: 'counter', key: 'XP_EARNED_TOTAL', target: 10000 }, pathId: null, rewardXP: 500, displayOrder: 50 },
];

export const STREAK_MILESTONES: readonly number[] = [3, 7, 14, 30, 60, 100];

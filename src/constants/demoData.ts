import type { PathId } from '@/types/progression';
import type { Quest } from '@/types/quest';
import type { Achievement } from '@/types/achievement';
import type { DemoPathStat } from '@/services/playerSelectors';

/**
 * Phase 1/2 demonstration content that is NOT player progression state.
 * Player XP/levels now live in the progression store (seeded demo in
 * services/seedService.ts). The headline metrics below (CGPA, problems
 * solved…) are Phase 3 domain placeholders shown alongside engine XP.
 */
export const DEMO_PATH_STATS: Record<PathId, DemoPathStat> = {
  academics: { statLabel: 'CGPA', statValue: '8.6 / 10' },
  dsa: { statLabel: 'Problems solved', statValue: '86 solved' },
  gate: { statLabel: 'Syllabus completion', statValue: '12% complete' },
  achievements: { statLabel: 'Achievements unlocked', statValue: '3 unlocked' },
};

export const DEMO_QUESTS: readonly Quest[] = [
  {
    id: 'demo-q1',
    title: 'Revise one weak topic',
    description: 'Spend 25 focused minutes revising a topic from class.',
    cadence: 'daily',
    pathId: 'academics',
    status: 'in_progress',
    rewardXpPreview: 20,
    progressLabel: '1 of 2 sessions',
  },
  {
    id: 'demo-q2',
    title: 'Solve 2 DSA problems',
    description: 'Complete two problems and note the approach you used.',
    cadence: 'daily',
    pathId: 'dsa',
    status: 'in_progress',
    rewardXpPreview: 30,
    progressLabel: '0 of 2 solved',
  },
  {
    id: 'demo-q3',
    title: 'GATE sectional mock',
    description: 'Attempt one timed sectional mock and review mistakes.',
    cadence: 'weekly',
    pathId: 'gate',
    status: 'available',
    rewardXpPreview: 60,
    progressLabel: 'Not started',
  },
  {
    id: 'demo-q4',
    title: 'Read 20 pages',
    description: 'A custom quest of your own — finish a short reading block.',
    cadence: 'custom',
    pathId: 'academics',
    status: 'available',
    rewardXpPreview: 15,
    progressLabel: 'Not started',
  },
  {
    id: 'demo-q5',
    title: 'Log one real-world win',
    description: 'Record something you genuinely accomplished today.',
    cadence: 'weekly',
    pathId: 'achievements',
    status: 'completed',
    rewardXpPreview: 25,
    progressLabel: 'Completed · demo',
  },
];

export const DEMO_ACHIEVEMENTS: readonly Achievement[] = [
  {
    id: 'demo-a1',
    title: 'First Steps',
    description: 'Create your player profile and enable your first path.',
    pathId: 'achievements',
    unlocked: true,
    tierLabel: 'Bronze',
  },
  {
    id: 'demo-a2',
    title: 'On the Board',
    description: 'Reach Level 5 on any single path.',
    unlocked: true,
    tierLabel: 'Silver',
  },
  {
    id: 'demo-a3',
    title: 'Seven-Day Streak',
    description: 'Complete a quest seven days in a row.',
    pathId: 'achievements',
    unlocked: true,
    tierLabel: 'Silver',
  },
  {
    id: 'demo-a4',
    title: 'Problem Solver',
    description: 'Solve 100 DSA problems across any platform.',
    pathId: 'dsa',
    unlocked: false,
    tierLabel: 'Gold',
  },
  {
    id: 'demo-a5',
    title: 'Syllabus Runner',
    description: 'Finish 50% of your GATE syllabus checklist.',
    pathId: 'gate',
    unlocked: false,
    tierLabel: 'Gold',
  },
  {
    id: 'demo-a6',
    title: 'Ascendant',
    description: 'Reach a global rank title beyond Novice Ascendant.',
    unlocked: false,
    tierLabel: 'Legendary',
  },
];

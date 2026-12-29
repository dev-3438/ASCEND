import type { ActivityTemplate } from '../types/activity';

/**
 * Provisional XP reward table (Phase 2 balancing — tune freely).
 * Awarding always goes through the progression service; a template only
 * declares what an activity is worth and which path it feeds.
 */
export const ACTIVITY_CATALOG: readonly ActivityTemplate[] = [
  { id: 'study-session', title: 'Complete a study session', path: 'academics', baseXP: 10, category: 'Study' },
  { id: 'academic-task', title: 'Complete an academic task', path: 'academics', baseXP: 20, category: 'Coursework' },
  { id: 'dsa-easy', title: 'Solve an Easy DSA problem', path: 'dsa', baseXP: 10, category: 'Problem solving' },
  { id: 'dsa-medium', title: 'Solve a Medium DSA problem', path: 'dsa', baseXP: 20, category: 'Problem solving' },
  { id: 'dsa-hard', title: 'Solve a Hard DSA problem', path: 'dsa', baseXP: 40, category: 'Problem solving' },
  { id: 'gate-lecture', title: 'Complete a GATE lecture', path: 'gate', baseXP: 15, category: 'Lecture' },
  { id: 'gate-dpp', title: 'Complete a GATE DPP', path: 'gate', baseXP: 20, category: 'Practice' },
  { id: 'gate-pyq', title: 'Complete a GATE PYQ session', path: 'gate', baseXP: 25, category: 'PYQs' },
  { id: 'mock-test', title: 'Complete a mock test', path: 'gate', baseXP: 50, category: 'Mock test' },
  { id: 'achievement-add', title: 'Add an achievement', path: 'achievements', baseXP: 30, category: 'Milestone' },
];

export function getActivityTemplate(templateId: string): ActivityTemplate | undefined {
  return ACTIVITY_CATALOG.find((item) => item.id === templateId);
}

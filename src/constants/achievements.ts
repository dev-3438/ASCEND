import type { AchievementCategory, AchievementRewardKind } from '@/types/achievements';

export const ACHIEVEMENT_CATEGORIES: readonly AchievementCategory[] = [
  'Projects', 'Internships', 'Certifications', 'Competitions', 'Hackathons',
  'Research', 'Publications', 'Awards', 'Academic Milestones', 'Personal Milestones', 'Other',
];

export const ACHIEVEMENT_XP_BY_KIND: Record<AchievementRewardKind, number> = {
  achievement: 30,
  'project-milestone': 40,
  internship: 60,
  certificate: 30,
  competition: 75,
  'major-award': 100,
};

export function rewardKindForCategory(category: string): AchievementRewardKind {
  switch (category.trim()) {
    case 'Projects':
    case 'Hackathons':
      return 'project-milestone';
    case 'Internships':
      return 'internship';
    case 'Certifications':
      return 'certificate';
    case 'Competitions':
      return 'competition';
    case 'Awards':
      return 'major-award';
    default:
      return 'achievement';
  }
}

export function achievementActivityId(achievementId: string): string {
  return `achievements:add:${achievementId}`;
}

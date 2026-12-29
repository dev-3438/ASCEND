export type AchievementCategory =
  | 'Projects' | 'Internships' | 'Certifications' | 'Competitions' | 'Hackathons'
  | 'Research' | 'Publications' | 'Awards' | 'Academic Milestones' | 'Personal Milestones' | 'Other';

export type AchievementRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type VerificationStatus = 'self-reported' | 'evidence-attached' | 'verified' | 'pending-verification';

export type EvidenceType = 'none' | 'link' | 'local-reference';

/** Reward lane chosen at creation; editing category/rarity never changes it. */
export type AchievementRewardKind = 'achievement' | 'project-milestone' | 'internship' | 'certificate' | 'competition' | 'major-award';

export interface AchievementRecord {
  id: string;
  playerId: string;
  title: string;
  /** Preset category or a custom category string. */
  category: string;
  description: string;
  /** YYYY-MM-DD. */
  dateAchieved: string;
  organization: string;
  issuingInstitution: string;
  evidenceType: EvidenceType;
  /** External URL (type link) or a private local reference label/path copy (type local-reference). Never uploaded. */
  evidenceReference: string;
  externalUrl: string | null;
  notes: string;
  verificationStatus: VerificationStatus;
  rarity: AchievementRarity;
  rewardKind: AchievementRewardKind;
  /** XP snapshot fixed at creation from constants; reversal finder uses it. */
  xpRewardAmount: number;
  createdAt: string;
  updatedAt: string;
}

export type AchievementsHistoryEventType =
  | 'achievement-created' | 'achievement-updated' | 'achievement-deleted';

export interface AchievementsHistoryEvent {
  id: string;
  playerId: string;
  type: AchievementsHistoryEventType;
  title: string;
  description: string;
  entityType: 'achievement';
  entityId: string | null;
  createdAt: string;
}

export interface AchievementInput {
  title: string;
  category: string;
  description: string;
  dateAchieved: string;
  organization: string;
  issuingInstitution: string;
  evidenceType: EvidenceType;
  evidenceReference: string;
  externalUrl: string;
  notes: string;
  verificationStatus: VerificationStatus;
  rarity: AchievementRarity;
  rewardKind: AchievementRewardKind;
}

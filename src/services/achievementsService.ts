import type { AchievementInput, AchievementRecord } from '@/types/achievements';
import { isValidDateKey, type FieldErrors } from '@/services/academicValidation';
import { validateUrlField } from '@/services/dsaService';

export type { FieldErrors };

const RARITIES: readonly string[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];
const VERIFICATIONS: readonly string[] = ['self-reported', 'evidence-attached', 'verified', 'pending-verification'];
const REWARD_KINDS: readonly string[] = ['achievement', 'project-milestone', 'internship', 'certificate', 'competition', 'major-award'];

export function validateAchievementInput(input: AchievementInput): FieldErrors {
  const e: FieldErrors = {};
  if (input.title.trim() === '') e.title = 'Title is required.';
  if (input.category.trim() === '') e.category = 'Category is required (presets or your own custom category).';
  if (input.dateAchieved.trim() === '' || !isValidDateKey(input.dateAchieved)) e.dateAchieved = 'Use YYYY-MM-DD format.';
  if (!RARITIES.includes(input.rarity)) e.rarity = 'Choose a rarity label.';
  if (!VERIFICATIONS.includes(input.verificationStatus)) e.verificationStatus = 'Choose a verification status.';
  if (!REWARD_KINDS.includes(input.rewardKind)) e.rewardKind = 'Choose a reward type.';
  const urlErr = validateUrlField(input.externalUrl);
  if (urlErr) e.externalUrl = urlErr;
  if (input.evidenceType === 'link') {
    const evErr = validateUrlField(input.evidenceReference);
    if (input.evidenceReference.trim() === '') e.evidenceReference = 'Paste the evidence URL, or change evidence type.';
    else if (evErr) e.evidenceReference = evErr;
  }
  if (input.verificationStatus === 'verified') {
    // Guardrail: the app has no verification process, so warn via error only when
    // the user claims verified with no evidence reference at all.
    if (input.evidenceReference.trim() === '' && input.externalUrl.trim() === '') {
      e.verificationStatus = '“Verified” needs an evidence link/reference — this app cannot officially verify achievements.';
    }
  }
  return e;
}

export interface CountEntry { label: string; count: number }

export function countByKey(records: readonly AchievementRecord[], key: (r: AchievementRecord) => string): CountEntry[] {
  const map = new Map<string, number>();
  for (const r of records) { const k = key(r); map.set(k, (map.get(k) ?? 0) + 1); }
  return [...map.entries()].map(([label, count]) => ({ label, count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

export interface AchievementsSummary {
  total: number;
  byCategory: CountEntry[];
  byRarity: CountEntry[];
  byVerification: CountEntry[];
  recent: AchievementRecord[];
  latest: AchievementRecord | null;
  evidenceAttachedCount: number;
}

export function getAchievementsSummary(records: readonly AchievementRecord[]): AchievementsSummary {
  const sorted = [...records].sort((a, b) => b.dateAchieved.localeCompare(a.dateAchieved) || b.createdAt.localeCompare(a.createdAt));
  return {
    total: records.length,
    byCategory: countByKey(records, (r) => r.category),
    byRarity: countByKey(records, (r) => r.rarity),
    byVerification: countByKey(records, (r) => r.verificationStatus),
    recent: sorted.slice(0, 6),
    latest: sorted[0] ?? null,
    evidenceAttachedCount: records.filter((r) => r.evidenceType !== 'none' && r.evidenceReference.trim() !== '').length,
  };
}

export function filterAchievements(
  records: readonly AchievementRecord[],
  filter: { category?: string; rarity?: string; query?: string },
): AchievementRecord[] {
  const q = (filter.query ?? '').trim().toLowerCase();
  return records.filter((r) => {
    if (filter.category && filter.category !== 'All' && r.category !== filter.category) return false;
    if (filter.rarity && filter.rarity !== 'all' && r.rarity !== filter.rarity) return false;
    if (q && !`${r.title} ${r.category} ${r.description} ${r.organization}`.toLowerCase().includes(q)) return false;
    return true;
  }).sort((a, b) => b.dateAchieved.localeCompare(a.dateAchieved));
}

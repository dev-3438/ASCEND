export interface RankTierConfig {
  tier: string;
  title: string;
  minLevel: number;
  maxLevel: number | null;
}

/** Rank follows global level only. Tune thresholds/titles here. */
export const RANK_TIERS: readonly RankTierConfig[] = [
  { tier: 'E', title: 'Novice Ascendant', minLevel: 1, maxLevel: 4 },
  { tier: 'D', title: 'Rising Ascendant', minLevel: 5, maxLevel: 9 },
  { tier: 'C', title: 'Adept Ascendant', minLevel: 10, maxLevel: 19 },
  { tier: 'B', title: 'Elite Ascendant', minLevel: 20, maxLevel: 29 },
  { tier: 'A', title: 'Master Ascendant', minLevel: 30, maxLevel: 39 },
  { tier: 'S', title: 'Legendary Ascendant', minLevel: 40, maxLevel: null },
];

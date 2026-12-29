/**
 * XP curve configuration — tune balancing here, never in UI code.
 *
 * Level-up cost grows linearly: advancing from level L to L+1 costs
 * BASE_XP_FOR_LEVEL_UP + (L-1) * ADDITIONAL_XP_PER_LEVEL.
 *   L1→2: 100 · L2→3: 150 · L3→4: 200 · L4→5: 250 · L5→6: 300 …
 * Cumulative XP to reach level L has a closed form in the service.
 */
export const XP_CURVE = {
  baseXPForLevelUp: 100,
  additionalXPPerLevel: 50,
} as const;

export const INITIAL_PLAYER_LEVEL = 1;
export const INITIAL_PLAYER_XP = 0;

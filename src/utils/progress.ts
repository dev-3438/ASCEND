export function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(Math.max(value, 0), 1);
}

/** Display ratio only — Phase 1 performs no levelling calculations. */
export function getProgressRatio(currentXp: number, xpToNextLevel: number): number {
  if (xpToNextLevel <= 0) return 0;
  return clamp01(currentXp / xpToNextLevel);
}

export function getRemainingXp(currentXp: number, xpToNextLevel: number): number {
  return Math.max(xpToNextLevel - currentXp, 0);
}

const numberFormatter = new Intl.NumberFormat('en-IN');

export function formatNumber(value: number): string {
  return numberFormatter.format(Math.round(value));
}

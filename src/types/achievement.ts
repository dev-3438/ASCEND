import type { PathId } from './progression';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  pathId?: PathId;
  unlocked: boolean;
  /** Display label such as "Bronze", "Silver", "Gold", "Legendary". */
  tierLabel: string;
}

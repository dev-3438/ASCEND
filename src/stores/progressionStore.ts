import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { getAvatarPreset } from '@/constants/avatars';
import type { Player, EducationLevel } from '@/types/player';
import type { PathId, RankInfo } from '@/types/progression';
import type { XPTransaction } from '@/types/transaction';
import {
  applyAward,
  applyReversal,
  type AwardXPInput,
  type ApplyAwardResult,
  type ApplyReversalResult,
} from '@/services/progressionService';
import {
  deserializeProgressionSnapshot,
  serializeProgressionSnapshot,
  PROGRESSION_STORAGE_KEY,
} from '@/services/persistence';
import { buildDemoSeedState } from '@/services/seedService';
import { validateUsername } from '@/utils/username';
import { notifyXPAward } from '@/services/gamificationBridge';

export interface ProgressionCelebration {
  kind: 'level-up' | 'rank-up';
  level: number;
  rank: RankInfo;
  amount: number;
  path: PathId;
}

export interface LastXPGain {
  transactionId: string;
  amount: number;
  path: PathId;
  at: number;
}

interface ProgressionStore {
  player: Player;
  transactions: XPTransaction[];
  hasHydrated: boolean;
  celebration: ProgressionCelebration | null;
  lastGain: LastXPGain | null;

  hydrate: () => Promise<void>;
  awardActivity: (input: AwardXPInput) => ApplyAwardResult;
  reverseTransaction: (transactionId: string) => ApplyReversalResult;
  updateUsername: (rawUsername: string) => { ok: boolean; error: string | null };
  updateAvatar: (avatarId: string) => boolean;
  setPathEnabled: (path: PathId, enabled: boolean) => void;
  setEducationLevel: (level: EducationLevel) => void;
  clearCelebration: () => void;
  clearLastGain: () => void;
  resetToDemoSeed: () => void;
}

const seedState = buildDemoSeedState();
let hydrationInFlight = false;

function persistSnapshot(player: Player, transactions: XPTransaction[]): void {
  AsyncStorage.setItem(PROGRESSION_STORAGE_KEY, serializeProgressionSnapshot({ player, transactions })).catch(
    (error: unknown) => {
      console.warn('[ASCEND] Failed to persist progression state', error);
    },
  );
}

/**
 * Single persisted store for player + XP ledger (Phase 2).
 * Theme preference stays in themeStore (Phase 1). All mutations go through
 * the pure progression service and persist the whole snapshot afterwards;
 * the backend will replace this local persistence later.
 */
export const useProgressionStore = create<ProgressionStore>()((set, get) => {
  const commit = (player: Player, transactions: XPTransaction[], extra?: Partial<ProgressionStore>) => {
    set({ player, transactions, ...extra });
    persistSnapshot(player, transactions);
  };

  return {
    player: seedState.player,
    transactions: seedState.transactions,
    hasHydrated: false,
    celebration: null,
    lastGain: null,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const raw = await AsyncStorage.getItem(PROGRESSION_STORAGE_KEY);
        const snapshot = deserializeProgressionSnapshot(raw);
        if (snapshot) {
          set({ player: snapshot.player, transactions: snapshot.transactions, hasHydrated: true });
        } else {
          // First launch (or corrupt data): keep the deterministic demo seed
          // already in initial state and persist it as the baseline.
          set({ hasHydrated: true });
          persistSnapshot(get().player, get().transactions);
        }
      } catch (error) {
        console.warn('[ASCEND] Failed to load progression state', error);
        set({ hasHydrated: true });
      } finally {
        hydrationInFlight = false;
      }
    },

    awardActivity: (input) => {
      const state = get();
      const result = applyAward({ player: state.player, transactions: state.transactions }, input);
      if (!result.ok) return result;

      let celebration: ProgressionCelebration | null = null;
      if (result.rankAfter.tier !== result.rankBefore.tier) {
        celebration = {
          kind: 'rank-up',
          level: result.globalAfter.level,
          rank: result.rankAfter,
          amount: result.transaction.amount,
          path: result.transaction.path,
        };
      } else if (result.globalAfter.level > result.globalBefore.level) {
        celebration = {
          kind: 'level-up',
          level: result.globalAfter.level,
          rank: result.rankAfter,
          amount: result.transaction.amount,
          path: result.transaction.path,
        };
      }

      commit(result.player, result.transactions, {
        celebration: celebration ?? state.celebration,
        lastGain: {
          transactionId: result.transaction.id,
          amount: result.transaction.amount,
          path: result.transaction.path,
          at: Date.now(),
        },
      });

      // Phase 4: direct awards (demo panel / catalog) feed the gamification
      // event stream. Module and gamification rewards emit semantic events
      // themselves and must not double-count here.
      if (!input.source || input.source === 'direct') {
        notifyXPAward({
          activityId: result.transaction.activityId,
          templateId: input.activityTemplateId ?? null,
          title: result.transaction.activityTitle,
          path: result.transaction.path,
          amount: result.transaction.amount,
          levelBefore: result.globalBefore.level,
          levelAfter: result.globalAfter.level,
          rankBeforeLabel: result.rankBefore.label,
          rankAfterLabel: result.rankAfter.label,
        });
      }
      return result;
    },

    reverseTransaction: (transactionId) => {
      const state = get();
      const result = applyReversal({ player: state.player, transactions: state.transactions }, transactionId);
      if (!result.ok) return result;
      commit(result.player, result.transactions, {
        lastGain: {
          transactionId: result.transaction.id,
          amount: result.transaction.amount,
          path: result.transaction.path,
          at: Date.now(),
        },
      });
      return result;
    },

    updateUsername: (rawUsername) => {
      const { normalized, error } = validateUsername(rawUsername);
      if (error) return { ok: false, error };
      const current = get().player;
      if (current.username === normalized) return { ok: true, error: null };
      commit({ ...current, username: normalized }, get().transactions);
      return { ok: true, error: null };
    },

    updateAvatar: (avatarId) => {
      if (getAvatarPreset(avatarId).id !== avatarId) return false;
      const current = get().player;
      if (current.avatarId === avatarId) return true;
      commit({ ...current, avatarId }, get().transactions);
      return true;
    },

    setPathEnabled: (path, enabled) => {
      const current = get().player;
      const pathState = current.paths[path];
      if (!pathState || pathState.enabled === enabled) return;
      commit(
        { ...current, paths: { ...current.paths, [path]: { ...pathState, enabled } } },
        get().transactions,
      );
    },

    setEducationLevel: (level) => {
      const current = get().player;
      if (current.educationLevel === level) return;
      commit({ ...current, educationLevel: level }, get().transactions);
    },

    clearCelebration: () => set({ celebration: null }),
    clearLastGain: () => set({ lastGain: null }),

    resetToDemoSeed: () => {
      const fresh = buildDemoSeedState();
      set({ celebration: null, lastGain: null });
      commit(fresh.player, fresh.transactions);
    },
  };
});

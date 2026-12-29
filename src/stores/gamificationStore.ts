import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AchievementUnlock, ActivityEvent, GamificationCelebration, MilestoneUnlock, StreakState } from '@/types/gamification';
import { GAMIFICATION_STORAGE_KEY, deserializeGamificationSnapshot, serializeGamificationSnapshot } from '@/services/gamificationPersistence';
import { emptyGamificationCore } from '@/services/gamificationService';

interface GamificationStore {
  processedEventIds: string[];
  processedSourceKeys: string[];
  counters: Record<string, number>;
  streak: StreakState;
  achievementUnlocks: AchievementUnlock[];
  milestoneUnlocks: MilestoneUnlock[];
  recentEvents: ActivityEvent[];
  /** In-memory celebration queue (never persisted, so restarts never replay animations). */
  celebrations: GamificationCelebration[];
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  commitCore: (partial: {
    processedEventIds: string[]; processedSourceKeys: string[]; counters: Record<string, number>;
    streak: StreakState; achievementUnlocks: AchievementUnlock[]; milestoneUnlocks: MilestoneUnlock[];
  }, newEvents?: ActivityEvent[], celebrations?: GamificationCelebration[]) => void;
  dismissCelebration: (id: string) => void;
}

let hydrationInFlight = false;

export const useGamificationStore = create<GamificationStore>()((set, get) => {
  const persist = () => {
    const s = get();
    AsyncStorage.setItem(GAMIFICATION_STORAGE_KEY, serializeGamificationSnapshot({
      processedEventIds: s.processedEventIds, processedSourceKeys: s.processedSourceKeys, counters: s.counters,
      streak: s.streak, achievementUnlocks: s.achievementUnlocks, milestoneUnlocks: s.milestoneUnlocks, recentEvents: s.recentEvents,
    })).catch((e: unknown) => console.warn('[ASCEND] Failed to persist gamification state', e));
  };
  return {
    ...emptyGamificationCore(),
    recentEvents: [],
    celebrations: [],
    hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const snap = deserializeGamificationSnapshot(await AsyncStorage.getItem(GAMIFICATION_STORAGE_KEY));
        if (snap) set({ ...snap, hasHydrated: true });
        else { set({ hasHydrated: true }); persist(); }
      } catch (e) {
        console.warn('[ASCEND] Failed to load gamification state', e);
        set({ hasHydrated: true });
      } finally { hydrationInFlight = false; }
    },

    commitCore: (partial, newEvents, celebrations) => {
      set({
        ...partial,
        recentEvents: newEvents && newEvents.length ? [...newEvents, ...get().recentEvents].slice(0, 300) : get().recentEvents,
        celebrations: celebrations && celebrations.length ? [...get().celebrations, ...celebrations] : get().celebrations,
      });
      persist();
    },

    dismissCelebration: (id) => set({ celebrations: get().celebrations.filter((c) => c.id !== id) }),
  };
});

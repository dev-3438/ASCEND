import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { Quest, QuestStatus } from '@/types/gamification';
import { QUESTS_STORAGE_KEY, deserializeQuestsSnapshot, serializeQuestsSnapshot } from '@/services/gamificationPersistence';
import { canTransitionQuest } from '@/services/gamificationService';

interface QuestsStore {
  quests: Quest[];
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  setQuests: (quests: Quest[]) => void;
  pauseQuest: (id: string) => void;
  resumeQuest: (id: string) => void;
  cancelQuest: (id: string) => { ok: boolean; error: string | null };
  editPersonalQuest: (id: string, patch: { title: string; description: string; target: number; objectiveType?: Quest['objectiveType']; objectiveFilter?: Record<string, string> | null; difficulty?: Quest['difficulty']; xpReward?: number }) => { ok: boolean; error: string | null };
}

let hydrationInFlight = false;

export const useQuestsStore = create<QuestsStore>()((set, get) => {
  const persist = () => {
    AsyncStorage.setItem(QUESTS_STORAGE_KEY, serializeQuestsSnapshot(get().quests)).catch((e: unknown) =>
      console.warn('[ASCEND] Failed to persist quests', e),
    );
  };
  const commit = (quests: Quest[]) => { set({ quests }); persist(); };

  return {
    quests: [],
    hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const snap = deserializeQuestsSnapshot(await AsyncStorage.getItem(QUESTS_STORAGE_KEY));
        set({ quests: snap ?? [], hasHydrated: true });
        if (!snap) persist();
      } catch (e) {
        console.warn('[ASCEND] Failed to load quests', e);
        set({ hasHydrated: true });
      } finally { hydrationInFlight = false; }
    },

    setQuests: (quests) => commit(quests),

    pauseQuest: (id) => {
      commit(get().quests.map((q) => (q.id === id && q.category === 'personal' && (q.status === 'ACTIVE' || q.status === 'AVAILABLE')
        ? { ...q, metadata: { ...(q.metadata ?? {}), paused: '1' } } : q)));
    },

    resumeQuest: (id) => {
      commit(get().quests.map((q) => {
        if (q.id !== id) return q;
        const metadata = { ...(q.metadata ?? {}) };
        delete metadata.paused;
        return { ...q, metadata };
      }));
    },

    cancelQuest: (id) => {
      const quest = get().quests.find((q) => q.id === id);
      if (!quest) return { ok: false, error: 'Quest not found.' };
      if (quest.status === 'CLAIMED') return { ok: false, error: 'Claimed quests cannot be cancelled.' };
      if (quest.status === 'CANCELLED') return { ok: false, error: 'This quest is already cancelled.' };
      if (quest.status === 'COMPLETED') return { ok: false, error: 'Completed quests must be claimed (or left unclaimed) — they cannot be cancelled.' };
      if (!canTransitionQuest(quest.status, 'CANCELLED' as QuestStatus)) return { ok: false, error: 'This quest cannot be cancelled in its current state.' };
      commit(get().quests.map((q) => (q.id === id ? { ...q, status: 'CANCELLED' as QuestStatus } : q)));
      return { ok: true, error: null };
    },

    editPersonalQuest: (id, patch) => {
      const quest = get().quests.find((q) => q.id === id);
      if (!quest) return { ok: false, error: 'Quest not found.' };
      if (quest.category !== 'personal') return { ok: false, error: 'System quests cannot be edited.' };
      if (quest.status === 'CLAIMED' || quest.status === 'CANCELLED' || quest.status === 'EXPIRED') return { ok: false, error: 'Finished quests cannot be edited.' };
      if (patch.title.trim() === '') return { ok: false, error: 'Give your quest a title.' };
      if (patch.target < 1) return { ok: false, error: 'Target must be at least 1.' };
      const objectiveChanged = patch.objectiveType !== undefined && patch.objectiveType !== quest.objectiveType;
      commit(get().quests.map((q) => {
        if (q.id !== id) return q;
        // Changing the objective resets progress — old contributions are incompatible by definition.
        const base: Quest = objectiveChanged
          ? { ...q, current: 0, contributions: [], completionDate: null, status: q.status === 'COMPLETED' ? 'AVAILABLE' : q.status }
          : { ...q, current: Math.min(q.current, patch.target) };
        return {
          ...base,
          title: patch.title.trim(),
          description: patch.description.trim(),
          target: patch.target,
          objectiveType: patch.objectiveType ?? q.objectiveType,
          objectiveFilter: patch.objectiveFilter !== undefined ? patch.objectiveFilter : q.objectiveFilter,
          difficulty: patch.difficulty ?? q.difficulty,
          xpReward: patch.xpReward ?? q.xpReward,
        };
      }));
      return { ok: true, error: null };
    },
  };
});

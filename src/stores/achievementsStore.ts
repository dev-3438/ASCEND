import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { ACHIEVEMENT_XP_BY_KIND, achievementActivityId } from '@/constants/achievements';
import type { AchievementInput, AchievementRecord, AchievementsHistoryEvent, AchievementsHistoryEventType } from '@/types/achievements';
import { useProgressionStore } from '@/stores/progressionStore';
import { deserializeAchievementsSnapshot, serializeAchievementsSnapshot, ACHIEVEMENTS_STORAGE_KEY, type AchievementsLedgerState } from '@/services/achievementsPersistence';
import { validateAchievementInput, type FieldErrors } from '@/services/achievementsService';
import { awardPathXP, reversePostedRewards } from '@/services/moduleXP';
import { emitActivityEvent, emitReversalEvent } from '@/services/gamificationOrchestrator';
import { hasErrors } from '@/services/academicValidation';
import { createId } from '@/utils/id';

interface AchievementsStore extends AchievementsLedgerState {
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  createAchievement: (input: AchievementInput) => { ok: boolean; errors: FieldErrors };
  updateAchievement: (id: string, input: AchievementInput) => { ok: boolean; errors: FieldErrors };
  deleteAchievement: (id: string) => void;
}

function nowISO(): string { return new Date().toISOString(); }
let hydrationInFlight = false;

export const useAchievementsStore = create<AchievementsStore>()((set, get) => {
  const persist = () => {
    const s = get();
    AsyncStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, serializeAchievementsSnapshot({ records: s.records, history: s.history }))
      .catch((e: unknown) => console.warn('[ASCEND] Failed to persist achievements state', e));
  };
  const commit = (partial: Partial<AchievementsLedgerState>) => { set(partial); persist(); };
  const playerId = () => useProgressionStore.getState().player.id;
  const makeEvent = (type: AchievementsHistoryEventType, title: string, description: string, entityId: string | null): AchievementsHistoryEvent => ({
    id: createId('achhist'), playerId: playerId(), type, title, description, entityType: 'achievement', entityId, createdAt: nowISO(),
  });
  const toRecord = (input: AchievementInput, base: AchievementRecord): AchievementRecord => ({
    ...base,
    title: input.title.trim(), category: input.category.trim(), description: input.description.trim(),
    dateAchieved: input.dateAchieved.trim(), organization: input.organization.trim(),
    issuingInstitution: input.issuingInstitution.trim(), evidenceType: input.evidenceType,
    evidenceReference: input.evidenceReference.trim(),
    externalUrl: input.externalUrl.trim() === '' ? null : input.externalUrl.trim(),
    notes: input.notes.trim(), verificationStatus: input.verificationStatus, rarity: input.rarity,
    // rewardKind/xpRewardAmount are immutable after creation (no farming via edits).
    updatedAt: nowISO(),
  });

  return {
    records: [], history: [], hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const snap = deserializeAchievementsSnapshot(await AsyncStorage.getItem(ACHIEVEMENTS_STORAGE_KEY));
        if (snap) set({ records: snap.records, history: snap.history, hasHydrated: true });
        else { set({ hasHydrated: true }); persist(); }
      } catch (e) { console.warn('[ASCEND] Failed to load achievements state', e); set({ hasHydrated: true }); }
      finally { hydrationInFlight = false; }
    },

    createAchievement: (input) => {
      const errors = validateAchievementInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const ts = nowISO();
      const record: AchievementRecord = {
        id: createId('achievement'), playerId: playerId(),
        title: input.title.trim(), category: input.category.trim(), description: input.description.trim(),
        dateAchieved: input.dateAchieved.trim(), organization: input.organization.trim(),
        issuingInstitution: input.issuingInstitution.trim(), evidenceType: input.evidenceType,
        evidenceReference: input.evidenceReference.trim(),
        externalUrl: input.externalUrl.trim() === '' ? null : input.externalUrl.trim(),
        notes: input.notes.trim(), verificationStatus: input.verificationStatus, rarity: input.rarity,
        rewardKind: input.rewardKind, xpRewardAmount: ACHIEVEMENT_XP_BY_KIND[input.rewardKind],
        createdAt: ts, updatedAt: ts,
      };
      const event = makeEvent('achievement-created', 'Achievement added', `${record.title} (${record.category} · ${record.rarity}) was added to your collection.`, record.id);
      commit({ records: [...get().records, record], history: [event, ...get().history] });
      awardPathXP({
        path: 'achievements', activityId: achievementActivityId(record.id), amount: record.xpRewardAmount,
        activityTitle: 'Add an achievement', description: `${record.title} added (${record.rewardKind}).`,
      });
      emitActivityEvent({ type: 'ACHIEVEMENT_ADDED', source: 'achievements', sourceActivityId: achievementActivityId(record.id), xpAmount: record.xpRewardAmount, metadata: { category: record.category, rewardKind: record.rewardKind } });
      return { ok: true, errors: {} };
    },

    updateAchievement: (id, input) => {
      const errors = validateAchievementInput(input);
      if (hasErrors(errors)) return { ok: false, errors };
      const prev = get().records.find((r) => r.id === id);
      if (!prev) return { ok: false, errors: { achievement: 'Achievement not found.' } };
      const next = toRecord(input, prev);
      const event = makeEvent('achievement-updated', 'Achievement updated', `${next.title} details were edited. Editing, rarity or status changes never award XP again.`, id);
      commit({ records: get().records.map((r) => (r.id === id ? next : r)), history: [event, ...get().history] });
      return { ok: true, errors: {} };
    },

    deleteAchievement: (id) => {
      const record = get().records.find((r) => r.id === id);
      if (!record) return;
      const event = makeEvent('achievement-deleted', 'Achievement deleted', `${record.title} was deleted. Its XP reward was reversed; this history entry is preserved.`, id);
      commit({ records: get().records.filter((r) => r.id !== id), history: [event, ...get().history] });
      reversePostedRewards([achievementActivityId(id)]);
      emitReversalEvent({ source: 'achievements', sourceActivityIds: [achievementActivityId(id)], xpAmount: record.xpRewardAmount, label: 'Achievement deleted' });
    },
  };
});

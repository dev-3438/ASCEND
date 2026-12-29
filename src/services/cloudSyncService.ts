/**
 * Cloud sync engine (Phase 5) — offline-first, server-authoritative.
 *
 * Design (see docs/PHASE5_AUDIT.md and backend README):
 * - Local stores remain the UI's source of truth and keep working fully
 *   offline. This service diffs local collections against a persisted
 *   "baseline" (id -> content hash of the last server-acknowledged state)
 *   and pushes only real changes as idempotent sync operations.
 * - Push first, then pull: locally-made changes win on conflicts for
 *   entities changed since the last ack; entities the server changed move
 *   down via cursor pulls. Tombstones delete locally (a deletion is an
 *   explicit user action and wins). No generic last-write-wins on the
 *   server: every operation is re-validated through the same domain
 *   services as the REST API, and XP is always recomputed server-side.
 * - First sign-in on a fresh server account migrates pre-existing local
 *   data through POST /sync/migrate (server re-derives every reward and
 *   cross-checks the client ledger; nothing local is deleted before ack).
 * - Custom gamification events (CUSTOM_VALIDATED_OBJECTIVE) are forwarded;
 *   module events are derived by the server from entity operations.
 * - When cloud env vars are absent this module is inert (cloudConfigured
 *   false) and local behaviour is byte-identical to Phases 2-4.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';

import { CLOUD_SYNC_STORAGE_KEY, SYNC_DEBOUNCE_MS, cloudConfigured } from '@/config/cloud';
import { ACHIEVEMENT_DEFINITIONS, MILESTONE_DEFINITIONS } from '@/constants/gamification';
import { useAcademicsStore } from '@/stores/academicsStore';
import { useAchievementsStore } from '@/stores/achievementsStore';
import { useDsaStore } from '@/stores/dsaStore';
import { useGamificationStore } from '@/stores/gamificationStore';
import { useGateStore } from '@/stores/gateStore';
import { useNotificationsStore } from '@/stores/notificationsStore';
import { useProgressionStore } from '@/stores/progressionStore';
import { useQuestsStore } from '@/stores/questsStore';
import type { Quest } from '@/types/gamification';
import type { Player } from '@/types/player';
import type { XPTransaction } from '@/types/transaction';
import { ApiError, apiFetch } from './apiClient';
import { getCloudSession, onCloudAuthChange } from './supabaseClient';

/* ------------------------------------------------------------------ types */

type AnyEntity = { id: string } & Record<string, unknown>;

interface SyncState {
  cursor: string | null;
  /** entityType -> id -> content hash acknowledged by the server. */
  baseline: Record<string, Record<string, string>>;
  /** Hashes the server already rejected (skip until content changes). */
  rejected: Record<string, string>;
  claimedQuestIds: string[];
  sentEventIds: string[];
  migratedForUserId: string | null;
  serverPlayerId: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
}

export interface CloudSyncStatus {
  configured: boolean;
  signedIn: boolean;
  email: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
}

const DEFAULT_STATE: SyncState = {
  cursor: null,
  baseline: {},
  rejected: {},
  claimedQuestIds: [],
  sentEventIds: [],
  migratedForUserId: null,
  serverPlayerId: null,
  lastSyncAt: null,
  lastError: null,
};

let state: SyncState = { ...DEFAULT_STATE };
let stateLoaded = false;
let applyingRemote = false;
let inFlight: Promise<void> | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let opCounter = 0;

async function loadState(): Promise<void> {
  if (stateLoaded) return;
  try {
    const raw = await AsyncStorage.getItem(CLOUD_SYNC_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SyncState>;
      state = { ...DEFAULT_STATE, ...parsed, baseline: parsed.baseline ?? {}, rejected: parsed.rejected ?? {} };
    }
  } catch {
    state = { ...DEFAULT_STATE };
  }
  stateLoaded = true;
}

async function saveState(): Promise<void> {
  try {
    await AsyncStorage.setItem(CLOUD_SYNC_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage failures must never break local play */
  }
}

export async function getCloudSyncStatus(): Promise<CloudSyncStatus> {
  await loadState();
  const session = await getCloudSession().catch(() => null);
  return {
    configured: cloudConfigured,
    signedIn: Boolean(session),
    email: session?.user.email ?? null,
    lastSyncAt: state.lastSyncAt,
    lastError: state.lastError,
  };
}

/* ---------------------------------------------------------------- hashing */

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

function hashEntity(entity: unknown): string {
  const text = stableStringify(entity);
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) {
    h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  }
  return h.toString(36);
}

function newOpId(): string {
  opCounter += 1;
  return `op-${Date.now().toString(36)}-${opCounter.toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

const deviceTimezone = (): string =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

/* ------------------------------------------------------------ collections */

interface CollectionDef {
  entityType: string;
  /** Lower pushes first (FK dependencies: terms before subjects, etc.). */
  rank: number;
  deletable: boolean;
  getLocal: () => AnyEntity[];
  /** Merge server items into the local store (server fields win per item). */
  applyRemote: (items: AnyEntity[]) => void;
  applyDeletions: (ids: string[]) => void;
}

function mergeById<T extends { id: string }>(local: T[], remote: T[]): T[] {
  const byId = new Map<string, T>();
  const order: string[] = [];
  for (const item of local) {
    byId.set(item.id, item);
    order.push(item.id);
  }
  for (const item of remote) {
    if (!byId.has(item.id)) order.push(item.id);
    const existing = byId.get(item.id);
    byId.set(item.id, existing ? { ...existing, ...item } : item);
  }
  return order.map((id) => byId.get(id) as T);
}

function withoutIds<T extends { id: string }>(items: T[], ids: Set<string>): T[] {
  return items.filter((item) => !ids.has(item.id));
}

const asEntities = (items: readonly unknown[]): AnyEntity[] => items as AnyEntity[];

const COLLECTIONS: CollectionDef[] = [
  {
    entityType: 'education_profile', rank: 0, deletable: false,
    getLocal: () => {
      const p = useAcademicsStore.getState().profile;
      return p ? [asEntities([p])[0]] : [];
    },
    applyRemote: (items) => { if (items[0]) useAcademicsStore.setState({ profile: items[0] as never }); },
    applyDeletions: () => undefined,
  },
  {
    entityType: 'player_profile', rank: 0, deletable: false,
    getLocal: () => {
      const p = useProgressionStore.getState().player;
      return [{ id: 'me', username: p.username, avatarId: p.avatarId, educationLevel: p.educationLevel }];
    },
    applyRemote: () => undefined, // profile identity is local; settings/username converge via push
    applyDeletions: () => undefined,
  },
  {
    entityType: 'player_settings', rank: 0, deletable: false,
    getLocal: () => {
      const player = useProgressionStore.getState().player;
      const enabledPaths = (Object.keys(player.paths) as Array<keyof typeof player.paths>)
        .filter((path) => player.paths[path].enabled);
      return [{
        id: 'me',
        enabledPaths,
        notificationPreferences: useNotificationsStore.getState().prefs,
        timezone: deviceTimezone(),
      }];
    },
    applyRemote: () => undefined,
    applyDeletions: () => undefined,
  },
  {
    entityType: 'grading_scheme', rank: 1, deletable: false,
    getLocal: () => asEntities(useAcademicsStore.getState().schemes.filter((s) => !s.isPreset)),
    applyRemote: (items) => {
      const current = useAcademicsStore.getState().schemes;
      const presets = current.filter((s) => s.isPreset);
      useAcademicsStore.setState({ schemes: mergeById(presets, items as never[]) as never });
    },
    applyDeletions: () => undefined,
  },
  {
    entityType: 'gate_profile', rank: 1, deletable: false,
    getLocal: () => {
      const p = useGateStore.getState().profile;
      return p ? [asEntities([p])[0]] : [];
    },
    applyRemote: (items) => { if (items[0]) useGateStore.setState({ profile: items[0] as never }); },
    applyDeletions: () => undefined,
  },
  {
    entityType: 'academic_term', rank: 2, deletable: true,
    getLocal: () => asEntities(useAcademicsStore.getState().terms),
    applyRemote: (items) => {
      const s = useAcademicsStore.getState();
      useAcademicsStore.setState({ terms: mergeById(s.terms, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useAcademicsStore.getState();
      useAcademicsStore.setState({ terms: withoutIds(s.terms, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_subject', rank: 2, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().subjects),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ subjects: mergeById(s.subjects, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ subjects: withoutIds(s.subjects, new Set(ids)) as never });
    },
  },
  {
    entityType: 'academic_subject', rank: 3, deletable: true,
    getLocal: () => asEntities(useAcademicsStore.getState().subjects),
    applyRemote: (items) => {
      const s = useAcademicsStore.getState();
      useAcademicsStore.setState({ subjects: mergeById(s.subjects, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useAcademicsStore.getState();
      useAcademicsStore.setState({ subjects: withoutIds(s.subjects, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_topic', rank: 3, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().topics),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ topics: mergeById(s.topics, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ topics: withoutIds(s.topics, new Set(ids)) as never });
    },
  },
  {
    entityType: 'dsa_problem', rank: 4, deletable: true,
    getLocal: () => asEntities(useDsaStore.getState().problems),
    applyRemote: (items) => {
      const s = useDsaStore.getState();
      useDsaStore.setState({ problems: mergeById(s.problems, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useDsaStore.getState();
      useDsaStore.setState({ problems: withoutIds(s.problems, new Set(ids)) as never });
    },
  },
  {
    entityType: 'dsa_contest', rank: 4, deletable: true,
    getLocal: () => asEntities(useDsaStore.getState().contests),
    applyRemote: (items) => {
      const s = useDsaStore.getState();
      useDsaStore.setState({ contests: mergeById(s.contests, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useDsaStore.getState();
      useDsaStore.setState({ contests: withoutIds(s.contests, new Set(ids)) as never });
    },
  },
  {
    entityType: 'dsa_session', rank: 4, deletable: true,
    getLocal: () => asEntities(useDsaStore.getState().sessions),
    applyRemote: (items) => {
      const s = useDsaStore.getState();
      useDsaStore.setState({ sessions: mergeById(s.sessions, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useDsaStore.getState();
      useDsaStore.setState({ sessions: withoutIds(s.sessions, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_lecture', rank: 4, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().lectures),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ lectures: mergeById(s.lectures, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ lectures: withoutIds(s.lectures, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_dpp', rank: 4, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().dppSessions),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ dppSessions: mergeById(s.dppSessions, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ dppSessions: withoutIds(s.dppSessions, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_pyq', rank: 4, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().pyqSessions),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ pyqSessions: mergeById(s.pyqSessions, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ pyqSessions: withoutIds(s.pyqSessions, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_mock', rank: 4, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().mocks),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ mocks: mergeById(s.mocks, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ mocks: withoutIds(s.mocks, new Set(ids)) as never });
    },
  },
  {
    entityType: 'gate_revision', rank: 4, deletable: true,
    getLocal: () => asEntities(useGateStore.getState().revisions),
    applyRemote: (items) => {
      const s = useGateStore.getState();
      useGateStore.setState({ revisions: mergeById(s.revisions, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useGateStore.getState();
      useGateStore.setState({ revisions: withoutIds(s.revisions, new Set(ids)) as never });
    },
  },
  {
    entityType: 'achievement_record', rank: 5, deletable: true,
    getLocal: () => asEntities(useAchievementsStore.getState().records),
    applyRemote: (items) => {
      const s = useAchievementsStore.getState();
      useAchievementsStore.setState({ records: mergeById(s.records, items as never[]) as never });
    },
    applyDeletions: (ids) => {
      const s = useAchievementsStore.getState();
      useAchievementsStore.setState({ records: withoutIds(s.records, new Set(ids)) as never });
    },
  },
];

/* --------------------------------------------------------------- push ops */

interface PushOp {
  opId: string;
  entityType: string;
  operation: string;
  entityId: string;
  payload: Record<string, unknown>;
}

function baselineFor(entityType: string): Record<string, string> {
  if (!state.baseline[entityType]) state.baseline[entityType] = {};
  return state.baseline[entityType];
}

function buildPushOps(): PushOp[] {
  const ops: PushOp[] = [];
  const sorted = [...COLLECTIONS].sort((a, b) => a.rank - b.rank);
  for (const def of sorted) {
    const local = def.getLocal();
    const base = baselineFor(def.entityType);
    const localIds = new Set<string>();
    for (const item of local) {
      localIds.add(item.id);
      const h = hashEntity(item);
      if (base[item.id] === h) continue;
      if (state.rejected[`${def.entityType}:${item.id}`] === h) continue;
      ops.push({ opId: newOpId(), entityType: def.entityType, operation: 'upsert', entityId: item.id, payload: item });
    }
    if (def.deletable) {
      for (const id of Object.keys(base)) {
        if (!localIds.has(id)) {
          ops.push({ opId: newOpId(), entityType: def.entityType, operation: 'delete', entityId: id, payload: {} });
        }
      }
    }
  }

  // Personal quests: upserts + claims (server derives progress/rewards).
  const quests = useQuestsStore.getState().quests;
  const questBase = baselineFor('personal_quest');
  for (const quest of quests) {
    if (quest.category !== 'personal') continue;
    const h = hashEntity(quest);
    if (questBase[quest.id] !== h && state.rejected[`personal_quest:${quest.id}`] !== h) {
      ops.push({
        opId: newOpId(), entityType: 'personal_quest', operation: 'upsert', entityId: quest.id,
        payload: {
          id: quest.id, title: quest.title, description: quest.description,
          objectiveType: quest.objectiveType, objectiveFilter: quest.objectiveFilter,
          target: quest.target, difficulty: quest.difficulty, pathId: quest.pathId,
        },
      });
    }
    if (quest.status === 'CLAIMED' && !state.claimedQuestIds.includes(quest.id)) {
      ops.push({ opId: newOpId(), entityType: 'personal_quest', operation: 'claim', entityId: quest.id, payload: {} });
    }
  }

  // Notification read/unread deltas + deletions (REST delete for removals).
  const notifBase = baselineFor('notification');
  const notifs = useNotificationsStore.getState().notifications;
  const notifIds = new Set<string>();
  for (const n of notifs) {
    notifIds.add(n.id);
    const h = hashEntity({ read: n.read });
    if (notifBase[n.id] !== h) {
      ops.push({
        opId: newOpId(), entityType: 'notification', operation: n.read ? 'read' : 'unread',
        entityId: n.id, payload: {},
      });
    }
  }
  for (const id of Object.keys(notifBase)) {
    if (!notifIds.has(id)) delete notifBase[id]; // deletion handled by REST below
  }
  return ops;
}

interface PushResponse {
  applied: number;
  rejected: number;
  duplicates: number;
  results: Array<{ opId: string; status: string; entityType?: string; entityId?: string; error?: string | null }>;
}

async function pushOps(ops: PushOp[]): Promise<void> {
  const byOpId = new Map(ops.map((op) => [op.opId, op]));
  for (let i = 0; i < ops.length; i += 100) {
    const chunk = ops.slice(i, i + 100);
    const res = await apiFetch<PushResponse>('/sync/push', { method: 'POST', body: { operations: chunk } });
    for (const result of res.results) {
      const op = byOpId.get(result.opId);
      if (!op) continue;
      if (result.status === 'applied' || result.status === 'duplicate') {
        if (op.operation === 'upsert') {
          const local = findLocal(op.entityType, op.entityId);
          if (local) baselineFor(op.entityType)[op.entityId] = hashEntity(local);
          delete state.rejected[`${op.entityType}:${op.entityId}`];
        } else if (op.operation === 'delete') {
          delete baselineFor(op.entityType)[op.entityId];
        } else if (op.operation === 'claim') {
          if (!state.claimedQuestIds.includes(op.entityId)) state.claimedQuestIds.push(op.entityId);
        } else if (op.operation === 'read' || op.operation === 'unread') {
          const n = useNotificationsStore.getState().notifications.find((x) => x.id === op.entityId);
          if (n) baselineFor('notification')[op.entityId] = hashEntity({ read: n.read });
        }
      } else {
        // Remember the rejected content hash so a permanently-invalid record
        // does not retry on every sync; editing it re-arms the push.
        const local = findLocal(op.entityType, op.entityId);
        if (local) state.rejected[`${op.entityType}:${op.entityId}`] = hashEntity(local);
      }
    }
  }
  // Notification deletions have no sync handler; remove server-side directly.
  const notifIds = new Set(useNotificationsStore.getState().notifications.map((n) => n.id));
  for (const id of Object.keys(baselineFor('notification'))) {
    if (!notifIds.has(id)) {
      try {
        await apiFetch(`/notifications/${id}`, { method: 'DELETE' });
      } catch {
        /* already gone server-side, or offline — baseline already dropped */
      }
      delete baselineFor('notification')[id];
    }
  }
}

function findLocal(entityType: string, id: string): AnyEntity | undefined {
  const def = COLLECTIONS.find((c) => c.entityType === entityType);
  if (def) return def.getLocal().find((item) => item.id === id);
  if (entityType === 'notification') {
    return useNotificationsStore.getState().notifications.find((n) => n.id === id) as AnyEntity | undefined;
  }
  if (entityType === 'personal_quest') {
    return useQuestsStore.getState().quests.find((q) => q.id === id) as AnyEntity | undefined;
  }
  return undefined;
}

async function pushCustomEvents(): Promise<void> {
  const events = useGamificationStore.getState().recentEvents
    .filter((e) => e.type === 'CUSTOM_VALIDATED_OBJECTIVE' && !state.sentEventIds.includes(e.id));
  for (const event of events) {
    try {
      await apiFetch('/sync/events', { method: 'POST', body: event });
      state.sentEventIds.push(event.id);
    } catch {
      break; // stop at first failure; retry next sync
    }
  }
  if (state.sentEventIds.length > 1000) state.sentEventIds = state.sentEventIds.slice(-1000);
}

/* ------------------------------------------------------------------ pull */

interface PullResponse {
  cursor: string;
  changes: Record<string, AnyEntity[]>;
  tombstones: Array<{ entityType: string; entityId: string; deletedAt: string }>;
  progression_summary: ProgressionSummary;
  unread_count?: number;
}

interface ProgressionSummary {
  playerId: string;
  globalXP: number;
  totalActivities: number;
  currentStreak: number;
  longestStreak: number;
  paths: Array<{ path: string; enabled: boolean; progress: { totalXP: number } }>;
}

interface GamificationSnapshotPart {
  counters: Record<string, number>;
  streak: { currentStreak: number; longestStreak: number; lastActiveDate: string | null; activeDays: string[] };
  achievementUnlocks: Array<{ achievementId: string; unlockedAt: string }>;
  milestoneUnlocks: Array<{ milestoneId: string; unlockedAt: string }>;
}

const ACHIEVEMENT_XP = new Map(ACHIEVEMENT_DEFINITIONS.map((d) => [d.id, d.rewardXP]));
const MILESTONE_XP = new Map(MILESTONE_DEFINITIONS.map((d) => [d.id, d.rewardXP]));
const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

function applyGamificationSnapshot(snap: GamificationSnapshotPart): void {
  const store = useGamificationStore.getState();
  const playerId = useProgressionStore.getState().player.id;
  const awarded = new Set(store.streak.awardedMilestones);
  for (const m of STREAK_MILESTONES) {
    if (snap.streak.longestStreak >= m) awarded.add(m);
  }
  store.commitCore({
    counters: snap.counters,
    streak: {
      currentStreak: snap.streak.currentStreak,
      longestStreak: snap.streak.longestStreak,
      lastActiveDateKey: snap.streak.lastActiveDate,
      activeDays: snap.streak.activeDays,
      awardedMilestones: [...awarded].sort((a, b) => a - b),
    },
    achievementUnlocks: snap.achievementUnlocks.map((u) => ({
      achievementId: u.achievementId,
      playerId,
      unlockedAt: u.unlockedAt,
      rewardXP: ACHIEVEMENT_XP.get(u.achievementId) ?? 0,
      verification: 'VERIFIED' as const,
    })),
    milestoneUnlocks: snap.milestoneUnlocks.map((u) => ({
      milestoneId: u.milestoneId,
      playerId,
      unlockedAt: u.unlockedAt,
      rewardXP: MILESTONE_XP.get(u.milestoneId) ?? 0,
    })),
    processedEventIds: store.processedEventIds,
    processedSourceKeys: store.processedSourceKeys,
  });
}

interface ServerLedgerEntry {
  id: string;
  activityId: string;
  title: string;
  description: string;
  path: string | null;
  amount: number;
  type: string;
  status: string;
  createdAt: string;
}

const TX_TYPE_MAP: Record<string, XPTransaction['type']> = {
  earned: 'earned', award: 'earned', reversal: 'reversed', reversed: 'reversed', adjustment: 'adjustment',
};

function mapLedgerEntry(entry: ServerLedgerEntry, playerId: string): XPTransaction {
  const reverses = entry.activityId.startsWith('reversal:') ? entry.activityId.slice('reversal:'.length) : undefined;
  return {
    id: entry.id,
    playerId,
    activityId: entry.activityId,
    activityTitle: entry.title,
    path: (entry.path ?? 'achievements') as XPTransaction['path'],
    amount: entry.amount,
    type: TX_TYPE_MAP[entry.type] ?? 'earned',
    description: entry.description ?? '',
    createdAt: entry.createdAt,
    status: entry.status === 'reversed' ? 'reversed' : 'posted',
    ...(reverses ? { reversesTransactionId: reverses } : {}),
  };
}

async function fetchLedger(playerId: string): Promise<XPTransaction[]> {
  const out: XPTransaction[] = [];
  let offset = 0;
  const limit = 500;
  for (;;) {
    const page = await apiFetch<{ items: ServerLedgerEntry[]; total: number }>(
      `/progression/ledger?limit=${limit}&offset=${offset}`,
    );
    out.push(...page.items.map((e) => mapLedgerEntry(e, playerId)));
    offset += page.items.length;
    if (page.items.length < limit || offset >= page.total || out.length >= 5000) break;
  }
  return out;
}

async function applyProgressionSummary(summary: ProgressionSummary, forceLedger: boolean): Promise<void> {
  const prog = useProgressionStore.getState();
  const needsLedger = forceLedger || summary.globalXP !== prog.player.globalXP;
  const gam = useGamificationStore.getState();
  const paths = { ...prog.player.paths };
  for (const p of summary.paths) {
    const key = p.path as keyof typeof paths;
    if (paths[key]) paths[key] = { enabled: p.enabled ?? paths[key].enabled, totalXP: p.progress.totalXP };
  }
  const player: Player = {
    ...prog.player,
    globalXP: summary.globalXP,
    paths,
    statistics: {
      ...prog.player.statistics,
      totalActivities: summary.totalActivities,
      totalAchievements: gam.achievementUnlocks.length,
      currentStreak: summary.currentStreak,
      longestStreak: summary.longestStreak,
    },
  };
  if (needsLedger) {
    const transactions = await fetchLedger(summary.playerId);
    useProgressionStore.setState({ player, transactions });
  } else {
    useProgressionStore.setState({ player });
  }
}

async function pullAndApply(forceLedger: boolean): Promise<void> {
  const query = state.cursor ? `?cursor=${encodeURIComponent(state.cursor)}` : '';
  const res = await apiFetch<PullResponse>(`/sync/pull${query}`);
  const changes = res.changes ?? {};

  for (const def of COLLECTIONS) {
    const items = changes[def.entityType];
    if (items && items.length > 0) {
      def.applyRemote(items);
      const base = baselineFor(def.entityType);
      for (const item of items) {
        const local = def.getLocal().find((x) => x.id === item.id);
        if (local) base[item.id] = hashEntity(local);
      }
    }
  }

  // Quests: server is authoritative for generated quest state/progress.
  const serverQuests = (changes.quest ?? []) as unknown as Quest[];
  if (serverQuests.length > 0) {
    const merged = mergeById(useQuestsStore.getState().quests, serverQuests);
    useQuestsStore.getState().setQuests(merged);
    for (const q of serverQuests) {
      if (q.status === 'CLAIMED' && !state.claimedQuestIds.includes(q.id)) state.claimedQuestIds.push(q.id);
      baselineFor('personal_quest')[q.id] = hashEntity(merged.find((x) => x.id === q.id) ?? q);
    }
  }

  // Notifications merge (server read-state wins).
  const serverNotifs = changes.notification;
  if (serverNotifs && serverNotifs.length > 0) {
    const current = useNotificationsStore.getState().notifications;
    const merged = mergeById(current, serverNotifs as never[]);
    useNotificationsStore.setState({ notifications: merged as never });
    for (const n of merged) baselineFor('notification')[n.id] = hashEntity({ read: n.read });
  }

  // Gamification snapshot (counters / streak / unlocks).
  const gamPart = changes.gamification?.[0] as unknown as GamificationSnapshotPart | undefined;
  if (gamPart) applyGamificationSnapshot(gamPart);

  // Tombstones delete locally and drop baseline entries.
  const tombByType = new Map<string, string[]>();
  for (const t of res.tombstones ?? []) {
    const list = tombByType.get(t.entityType) ?? [];
    list.push(t.entityId);
    tombByType.set(t.entityType, list);
  }
  for (const [entityType, ids] of tombByType) {
    const def = COLLECTIONS.find((c) => c.entityType === entityType);
    if (def) def.applyDeletions(ids);
    for (const id of ids) delete baselineFor(entityType)[id];
  }

  if (res.progression_summary) {
    await applyProgressionSummary(res.progression_summary, forceLedger);
  }
  state.cursor = res.cursor || state.cursor;
}

/* ------------------------------------------------------- account bootstrap */

function deriveUsername(raw: string): string {
  const slug = raw.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  if (slug.length >= 3) return slug;
  return `student_${Math.floor(Math.random() * 9000 + 1000)}`;
}

async function ensureServerPlayer(): Promise<void> {
  try {
    const me = await apiFetch<{ player: { id: string } | null }>('/auth/me');
    if (me.player) {
      state.serverPlayerId = me.player.id;
      return;
    }
    throw new ApiError(404, 'player_not_created', 'No server player yet.');
  } catch (err) {
    if (!(err instanceof ApiError) || err.status === 404) {
      // fall through to creation below
      if (err instanceof ApiError && err.status !== 404 && err.code !== 'player_not_created') throw err;
    } else {
      throw err;
    }
  }
  const local = useProgressionStore.getState().player;
  const base = deriveUsername(local.username || 'student');
  const attempts = [base, `${base}_${Math.floor(Math.random() * 900 + 100)}`];
  let lastError: unknown = null;
  for (const username of attempts) {
    try {
      const created = await apiFetch<{ id: string }>('/player', {
        method: 'POST',
        body: {
          username,
          avatarId: local.avatarId || 'avatar-1',
          educationLevel: local.educationLevel || 'undergraduate',
          timezone: deviceTimezone(),
        },
      });
      state.serverPlayerId = created.id;
      return;
    } catch (err) {
      lastError = err;
      if (!(err instanceof ApiError) || err.code !== 'username-taken') throw err;
    }
  }
  throw lastError;
}

function hasLocalDomainData(): boolean {
  const dsa = useDsaStore.getState();
  const gate = useGateStore.getState();
  const acad = useAcademicsStore.getState();
  return Boolean(
    dsa.problems.length || dsa.contests.length || dsa.sessions.length ||
    gate.subjects.length || gate.topics.length || gate.lectures.length ||
    gate.dppSessions.length || gate.pyqSessions.length || gate.mocks.length || gate.revisions.length ||
    acad.terms.length || acad.subjects.length || acad.profile ||
    useAchievementsStore.getState().records.length ||
    useQuestsStore.getState().quests.some((q) => q.category === 'personal'),
  );
}

function buildMigrationPayload(): Record<string, unknown> {
  const dsa = useDsaStore.getState();
  const gate = useGateStore.getState();
  const acad = useAcademicsStore.getState();
  const gam = useGamificationStore.getState();
  const prog = useProgressionStore.getState();
  return {
    educationProfile: acad.profile,
    gradingSchemes: acad.schemes.filter((s) => !s.isPreset),
    academicTerms: acad.terms,
    academicSubjects: acad.subjects,
    dsaProblems: dsa.problems,
    dsaContests: dsa.contests,
    dsaSessions: dsa.sessions,
    gateProfile: gate.profile,
    gateSubjects: gate.subjects,
    gateTopics: gate.topics,
    gateLectures: gate.lectures,
    gateDpps: gate.dppSessions,
    gatePyqs: gate.pyqSessions,
    gateMocks: gate.mocks,
    gateRevisions: gate.revisions,
    achievementRecords: useAchievementsStore.getState().records,
    quests: useQuestsStore.getState().quests,
    notifications: useNotificationsStore.getState().notifications,
    progression: {
      transactions: prog.transactions.map((t) => ({ activityId: t.activityId, amount: t.amount })),
    },
    gamification: {
      recentEvents: gam.recentEvents,
      streak: { activeDays: gam.streak.activeDays },
    },
  };
}

async function maybeFirstLoginMigration(userId: string): Promise<boolean> {
  if (state.migratedForUserId === userId) return false;
  const summary = await apiFetch<ProgressionSummary>('/progression/summary');
  const serverFresh = summary.globalXP === 0;
  if (serverFresh && hasLocalDomainData()) {
    await apiFetch('/sync/migrate', {
      method: 'POST',
      body: { batchId: `mobile-${userId}`, payload: buildMigrationPayload() },
    });
    state.migratedForUserId = userId;
    return true; // force ledger reconciliation after pull
  }
  // Existing server account: adopt. Local changes still push afterwards as
  // upserts (local-first pairing policy — see module docstring).
  state.migratedForUserId = userId;
  return false;
}

/* ------------------------------------------------------------------- core */

export function syncNow(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      await loadState();
      const session = await getCloudSession();
      if (!session) return;
      await ensureServerPlayer();
      const forceLedger = await maybeFirstLoginMigration(session.user.id);
      applyingRemote = true;
      try {
        const ops = buildPushOps();
        if (ops.length > 0) await pushOps(ops);
        await pushCustomEvents();
        await pullAndApply(forceLedger);
      } finally {
        applyingRemote = false;
      }
      state.lastSyncAt = new Date().toISOString();
      state.lastError = null;
      await saveState();
    } catch (err) {
      applyingRemote = false;
      state.lastError = err instanceof Error ? err.message : 'Cloud sync failed.';
      await saveState().catch(() => undefined);
      // Never throw into app lifecycle: local mode remains fully usable.
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function scheduleSync(): void {
  if (!cloudConfigured || applyingRemote) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void syncNow();
  }, SYNC_DEBOUNCE_MS);
}

/**
 * App bootstrap hook: call once after local stores hydrate. Inert when
 * cloud env vars are absent. Subscribes to every store so local edits sync
 * in the background (debounced) and on app foreground/auth changes.
 */
export function initCloudSync(): void {
  if (!cloudConfigured) return;
  void syncNow();
  onCloudAuthChange((_session, event) => {
    if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') void syncNow();
  });
  const stores = [
    useProgressionStore, useDsaStore, useGateStore, useAcademicsStore,
    useAchievementsStore, useQuestsStore, useNotificationsStore, useGamificationStore,
  ];
  for (const store of stores) {
    store.subscribe(() => scheduleSync());
  }
  AppState.addEventListener('change', (next) => {
    if (next === 'active') void syncNow();
  });
}

/**
 * Permanently delete the server-side account and all cloud data, then sign
 * out. Local on-device data is intentionally left untouched (the app falls
 * back to local mode). Evidence objects are removed server-side as part of
 * the cascade.
 */
export async function deleteCloudAccount(): Promise<void> {
  await loadState();
  await apiFetch('/player/me', { method: 'DELETE' });
  const { signOutCloud } = await import('./supabaseClient');
  await signOutCloud();
  state = { ...DEFAULT_STATE };
  stateLoaded = true;
  await saveState();
}

/**
 * Upload one evidence file for an achievement record through the private
 * storage flow (signed upload URL -> PUT -> server confirmation, which
 * upgrades the record to evidence-attached; users can never self-verify).
 * Web helper — native file picking needs a document-picker dependency and
 * is wired through the same signed-URL contract.
 */
export async function uploadEvidenceFile(recordId: string, file: File): Promise<void> {
  const mimeType = file.type || 'application/octet-stream';
  const initiated = await apiFetch<{ evidenceId: string; uploadUrl: string }>('/achievements/' + recordId + '/evidence', {
    method: 'POST',
    body: { filename: file.name, mimeType, sizeBytes: file.size },
  });
  const upload = await fetch(initiated.uploadUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': mimeType },
  });
  if (!upload.ok) throw new Error(`Evidence upload failed (${upload.status}).`);
  await apiFetch(`/achievements/${recordId}/evidence/${initiated.evidenceId}/complete`, { method: 'POST' });
  state.lastError = null;
  void syncNow();
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import type { AppNotification, NotificationCategory } from '@/types/gamification';
import {
  DEFAULT_NOTIFICATION_PREFS, NOTIFICATIONS_STORAGE_KEY, deserializeNotificationsSnapshot,
  serializeNotificationsSnapshot, type NotificationPrefs,
} from '@/services/gamificationPersistence';
import { createId } from '@/utils/id';

interface NotificationsStore {
  notifications: AppNotification[];
  prefs: NotificationPrefs;
  hasHydrated: boolean;
  hydrate: () => Promise<void>;
  addNotifications: (items: readonly Omit<AppNotification, 'id' | 'read' | 'schemaVersion'>[]) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  deleteNotification: (id: string) => void;
  setPref: (category: NotificationCategory, enabled: boolean) => void;
}

let hydrationInFlight = false;

export const useNotificationsStore = create<NotificationsStore>()((set, get) => {
  const persist = () => {
    AsyncStorage.setItem(NOTIFICATIONS_STORAGE_KEY, serializeNotificationsSnapshot(get().notifications, get().prefs)).catch((e: unknown) =>
      console.warn('[ASCEND] Failed to persist notifications', e),
    );
  };
  return {
    notifications: [],
    prefs: DEFAULT_NOTIFICATION_PREFS,
    hasHydrated: false,

    hydrate: async () => {
      if (get().hasHydrated || hydrationInFlight) return;
      hydrationInFlight = true;
      try {
        const snap = deserializeNotificationsSnapshot(await AsyncStorage.getItem(NOTIFICATIONS_STORAGE_KEY));
        set({ notifications: snap?.notifications ?? [], prefs: snap?.prefs ?? DEFAULT_NOTIFICATION_PREFS, hasHydrated: true });
        if (!snap) persist();
      } catch (e) {
        console.warn('[ASCEND] Failed to load notifications', e);
        set({ hasHydrated: true });
      } finally { hydrationInFlight = false; }
    },

    addNotifications: (items) => {
      if (items.length === 0) return;
      const { prefs } = get();
      const fresh: AppNotification[] = items
        .filter((n) => prefs[n.category] !== false)
        .map((n) => ({ ...n, id: createId('notif'), read: false, schemaVersion: 1 }));
      if (fresh.length === 0) return;
      set({ notifications: [...fresh, ...get().notifications].slice(0, 500) });
      persist();
    },

    markRead: (id) => {
      set({ notifications: get().notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) });
      persist();
    },

    markAllRead: () => {
      set({ notifications: get().notifications.map((n) => ({ ...n, read: true })) });
      persist();
    },

    deleteNotification: (id) => {
      set({ notifications: get().notifications.filter((n) => n.id !== id) });
      persist();
    },

    setPref: (category, enabled) => {
      set({ prefs: { ...get().prefs, [category]: enabled } });
      persist();
    },
  };
});

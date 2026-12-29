/**
 * Cloud configuration (Phase 5).
 *
 * Everything here is a PUBLIC, client-safe value that Expo inlines at build
 * time via EXPO_PUBLIC_* env vars. The Supabase service-role key must NEVER
 * appear in the app — it exists only on the FastAPI server.
 *
 * When any value is missing, `cloudConfigured` is false and the app runs in
 * its original fully-local mode (Phase 2/3/4 behaviour, unchanged).
 */
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

export const cloudConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY && API_URL);

/** Base URL of the versioned REST API (FastAPI). */
export const API_BASE = `${API_URL}/api/v1`;

export const CLOUD_SYNC_STORAGE_KEY = 'ascend.cloudsync.v1';

/** Milliseconds between a local change and the debounced background sync. */
export const SYNC_DEBOUNCE_MS = 1500;

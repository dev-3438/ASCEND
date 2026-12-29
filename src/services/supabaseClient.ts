/**
 * Supabase client (Phase 5) — identity provider ONLY.
 *
 * The anon key is safe to ship in the client (row-level security is enforced
 * by policies; the authoritative business logic lives in FastAPI, which
 * verifies Supabase JWTs server-side). The service-role key is never
 * referenced anywhere in this codebase.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient, type User } from '@supabase/supabase-js';

import { SUPABASE_ANON_KEY, SUPABASE_URL, cloudConfigured } from '@/config/cloud';

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!cloudConfigured) return null;
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

export interface CloudSession {
  session: Session;
  user: User;
}

export async function getCloudSession(): Promise<CloudSession | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return null;
  return { session: data.session, user: data.session.user };
}

export async function signInWithPassword(email: string, password: string): Promise<CloudSession> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Cloud sync is not configured in this build.');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  if (!data.session) throw new Error('Sign-in did not return a session.');
  return { session: data.session, user: data.user };
}

export async function signUpWithPassword(email: string, password: string): Promise<CloudSession | null> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Cloud sync is not configured in this build.');
  const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
  if (error) throw error;
  // With email confirmation enabled there is no session until the user
  // confirms via the emailed link — the UI surfaces that state honestly.
  if (!data.session || !data.user) return null;
  return { session: data.session, user: data.user };
}

export async function signOutCloud(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  await supabase.auth.signOut();
}

/** Subscribe to auth state changes; returns an unsubscribe function. */
export function onCloudAuthChange(
  cb: (session: CloudSession | null, event: string) => void,
): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    cb(session ? { session, user: session.user } : null, event);
  });
  return () => data.subscription.unsubscribe();
}

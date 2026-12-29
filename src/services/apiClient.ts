/**
 * Typed fetch wrapper for the FastAPI backend (Phase 5).
 *
 * - Attaches the Supabase access token (identity comes from the JWT;
 *   client-supplied player ids are never trusted by the server).
 * - Unwraps the server error envelope { error: { code, message }, requestId }
 *   into an ApiError with a stable machine-readable code.
 */
import { API_BASE } from '@/config/cloud';
import { getSupabase } from './supabaseClient';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(status: number, code: string, message: string, requestId: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Set false only for unauthenticated endpoints (e.g. /health). */
  auth?: boolean;
}

export async function apiFetch<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (auth) {
    const supabase = getSupabase();
    const session = supabase ? (await supabase.auth.getSession()).data.session : null;
    const token = session?.access_token;
    if (!token) {
      throw new ApiError(401, 'unauthenticated', 'You need to sign in before using cloud sync.');
    }
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (cause) {
    throw new ApiError(0, 'network_error', cause instanceof Error ? cause.message : 'Network request failed.');
  }

  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const envelope = payload as { error?: { code?: string; message?: string }; requestId?: string } | null;
    throw new ApiError(
      response.status,
      envelope?.error?.code ?? 'http_error',
      envelope?.error?.message ?? `Request failed (${response.status}).`,
      envelope?.requestId ?? null,
    );
  }
  return payload as T;
}

export const api = {
  get: <T = unknown>(path: string) => apiFetch<T>(path),
  post: <T = unknown>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body }),
  patch: <T = unknown>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PATCH', body }),
  put: <T = unknown>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PUT', body }),
  delete: <T = unknown>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};

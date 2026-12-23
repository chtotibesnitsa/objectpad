import { ERRORS } from '@shared/types';
import { LOCAL } from './asset';

/** Same-origin API. In production /api is rewritten to the backend; locally the dev server answers it. Preview builds answer it in the tab. */
export const API = '/api';
const KEY = 'peoplepad.session';

/** One request to the API: over the network, or to the in-browser preview backend. */
export const send = (path: string, init: RequestInit): Promise<Response> => (LOCAL ? import('./local').then(m => m.localFetch(`${API}${path}`, init)) : fetch(`${API}${path}`, init));

export class RequestError extends Error { code: string; status: number; constructor(code: string, message: string, status: number) { super(message); this.code = code; this.status = status; } }
/** Kept in memory as well, so a session still works where storage is blocked. A preview build's backend restarts with the page, so its session is never stored. */
let held: string | null = null;
export const getToken = (): string | null => { if (held || LOCAL) return held; try { return localStorage.getItem(KEY); } catch { return null; } };
export const setToken = (token: string | null): void => { held = token; if (LOCAL) return; try { if (token) localStorage.setItem(KEY, token); else localStorage.removeItem(KEY); } catch { /* Private mode: the session lasts for this page only. */ } };

export async function api<T>(path: string, options: { method?: string; body?: unknown; bytes?: Blob; headers?: Record<string, string>; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) }; const token = options.auth === false ? null : getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (options.bytes) { body = options.bytes; headers['Content-Type'] = 'image/jpeg'; } else if (options.body !== undefined) { body = JSON.stringify(options.body); headers['Content-Type'] = 'application/json'; }
  let res: Response;
  try { res = await send(path, { method: options.method ?? (body ? 'POST' : 'GET'), headers, body }); }
  catch { throw new RequestError('NETWORK', 'We could not reach PeoplePad. Check your connection and try again.', 0); }
  const data = await res.json().catch(() => null) as (T & { error?: string; message?: string }) | null;
  if (!res.ok || !data) { const code = data?.error ?? 'INTERNAL'; throw new RequestError(code, ERRORS[code] ?? data?.message ?? 'Something went wrong. Nothing was saved.', res.status); }
  return data;
}
export const errorText = (error: unknown): string => (error instanceof Error ? error.message : 'Something went wrong. Nothing was saved.');
export const errorCode = (error: unknown): string | null => (error instanceof RequestError ? error.code : null);

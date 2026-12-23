import { ApiError } from '../core/util.ts';
import type { Blob, Bucket, Keys, Query, Store } from '../core/store.ts';

/**
 * Supabase store over plain REST (PostgREST + Storage), so it needs no client library and runs on Deno, Node or Workers.
 * Uses the service role key, which only ever lives in the server environment. Schema: supabase/migrations.
 */
export function supabaseStore(url: string, serviceKey: string, mediaBase: string): Store {
  const base = url.replace(/\/$/, '');
  const headers = (extra: Record<string, string> = {}): Record<string, string> => ({ apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, ...extra });
  const rest = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const res = await fetch(`${base}/rest/v1/${path}`, { ...init, headers: { ...headers({ 'Content-Type': 'application/json' }), ...(init.headers as Record<string, string> | undefined) }, signal: AbortSignal.timeout(15_000) });
    return res;
  };
  const filter = (coll: string, q: Query): string => {
    const p = [`coll=eq.${encodeURIComponent(coll)}`];
    for (const k of ['k1', 'k2', 'u1', 'u2'] as const) if (q[k] !== undefined) p.push(`${k}=eq.${encodeURIComponent(q[k] as string)}`);
    if (q.minN1 !== undefined) p.push(`n1=gte.${q.minN1}`);
    return p.join('&');
  };
  const row = (coll: string, id: string, doc: unknown, keys: Keys) => ({ coll, id, data: doc, u1: keys.u1 ?? null, u2: keys.u2 ?? null, k1: keys.k1 ?? null, k2: keys.k2 ?? null, n1: keys.n1 ?? null, updated_at: new Date().toISOString() });
  const bucketName = (b: Bucket): string => (b === 'public' ? 'pp-public' : 'pp-private');
  const objectPath = (key: string): string => key.split('/').map(encodeURIComponent).join('/');
  return {
    async get<T>(coll: string, id: string) {
      const res = await rest(`pp_docs?coll=eq.${encodeURIComponent(coll)}&id=eq.${encodeURIComponent(id)}&select=data`);
      if (!res.ok) throw new ApiError('STORAGE', 503); const rows = await res.json() as { data: T }[]; return rows[0]?.data ?? null;
    },
    async set(coll, id, doc, keys = {}) {
      const res = await rest('pp_docs?on_conflict=coll,id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row(coll, id, doc, keys)) });
      if (res.status === 409) throw new ApiError('CONFLICT', 409); if (!res.ok) throw new ApiError('STORAGE', 503);
    },
    async create(coll, id, doc, keys = {}) {
      const res = await rest('pp_docs', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row(coll, id, doc, keys)) });
      if (res.status === 409) return false; if (!res.ok) throw new ApiError('STORAGE', 503); return true;
    },
    async del(coll, id) { const res = await rest(`pp_docs?coll=eq.${encodeURIComponent(coll)}&id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' }); if (!res.ok) throw new ApiError('STORAGE', 503); },
    async list<T>(coll: string, q: Query = {}) {
      const order = q.order ? `&order=${q.order === 'n1.desc' ? 'n1.desc.nullslast' : 'n1.asc.nullslast'}` : '&order=created_at.asc';
      const res = await rest(`pp_docs?${filter(coll, q)}&select=data${order}&limit=${q.limit ?? 100}&offset=${q.offset ?? 0}`);
      if (!res.ok) throw new ApiError('STORAGE', 503); return (await res.json() as { data: T }[]).map(r => r.data);
    },
    async count(coll, q = {}) {
      const res = await rest(`pp_docs?${filter(coll, q)}&select=id`, { method: 'HEAD', headers: { Prefer: 'count=exact' } });
      if (!res.ok) throw new ApiError('STORAGE', 503); return Number((res.headers.get('content-range') ?? '*/0').split('/')[1]) || 0;
    },
    async hit(key, windowMs) {
      const res = await rest('rpc/pp_hit', { method: 'POST', body: JSON.stringify({ p_key: key, p_window_ms: windowMs }) });
      if (!res.ok) throw new ApiError('STORAGE', 503); return Number(await res.json());
    },
    async blobPut(bucket, key, bytes, contentType) {
      const res = await fetch(`${base}/storage/v1/object/${bucketName(bucket)}/${objectPath(key)}`, { method: 'POST', headers: headers({ 'Content-Type': contentType, 'x-upsert': 'true', 'Cache-Control': 'public, max-age=31536000, immutable' }), body: bytes as BodyInit, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new ApiError('STORAGE', 503);
    },
    async blobGet(bucket, key): Promise<Blob | null> {
      const res = await fetch(`${base}/storage/v1/object/${bucketName(bucket)}/${objectPath(key)}`, { headers: headers(), signal: AbortSignal.timeout(60_000) });
      if (res.status === 404 || res.status === 400) return null; if (!res.ok) throw new ApiError('STORAGE', 503);
      return { bytes: new Uint8Array(await res.arrayBuffer()), contentType: res.headers.get('content-type') ?? 'application/octet-stream' };
    },
    async blobDel(bucket, key) { await fetch(`${base}/storage/v1/object/${bucketName(bucket)}/${objectPath(key)}`, { method: 'DELETE', headers: headers(), signal: AbortSignal.timeout(15_000) }).catch(() => undefined); },
    publicUrl(key) { return `${mediaBase.replace(/\/$/, '')}/${objectPath(key)}`; },
  };
}

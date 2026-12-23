import { ApiError } from '../core/util.ts';
import type { Blob, Bucket, Keys, Query, Store } from '../core/store.ts';

interface Row { doc: unknown; keys: Keys }

/**
 * In-process store for local development and tests. Pass `persist` to keep documents and blobs across restarts
 * (the dev server writes them under .data/). Never used in production.
 */
export function memoryStore(persist?: { load(): string | null; save(data: string): void }, publicUrl: (key: string) => string = key => `/media/${key}`): Store {
  const colls = new Map<string, Map<string, Row>>(); const blobs = new Map<string, Blob>(); const hits = new Map<string, { n: number; until: number }>();
  if (persist) {
    try {
      const raw = persist.load();
      if (raw) { const data = JSON.parse(raw) as { colls: Record<string, Record<string, Row>>; blobs: Record<string, { b: string; t: string }> }; for (const [c, rows] of Object.entries(data.colls)) colls.set(c, new Map(Object.entries(rows))); for (const [k, v] of Object.entries(data.blobs)) blobs.set(k, { bytes: Uint8Array.from(atob(v.b), ch => ch.charCodeAt(0)), contentType: v.t }); }
    } catch { /* A corrupt dev file starts empty. */ }
  }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (!persist || timer) return;
    timer = setTimeout(() => {
      timer = null; const out: { colls: Record<string, Record<string, Row>>; blobs: Record<string, { b: string; t: string }> } = { colls: {}, blobs: {} };
      for (const [c, rows] of colls) out.colls[c] = Object.fromEntries(rows);
      for (const [k, v] of blobs) { let s = ''; for (let i = 0; i < v.bytes.length; i += 8192) s += String.fromCharCode(...v.bytes.subarray(i, i + 8192)); out.blobs[k] = { b: btoa(s), t: v.contentType }; }
      persist.save(JSON.stringify(out));
    }, 300);
  };
  const coll = (name: string): Map<string, Row> => { let c = colls.get(name); if (!c) { c = new Map(); colls.set(name, c); } return c; };
  const clash = (name: string, id: string, keys: Keys): boolean => { for (const [other, row] of coll(name)) { if (other === id) continue; if (keys.u1 != null && row.keys.u1 === keys.u1) return true; if (keys.u2 != null && row.keys.u2 === keys.u2) return true; } return false; };
  const match = (row: Row, q: Query): boolean => (q.k1 === undefined || row.keys.k1 === q.k1) && (q.k2 === undefined || row.keys.k2 === q.k2) && (q.u1 === undefined || row.keys.u1 === q.u1) && (q.u2 === undefined || row.keys.u2 === q.u2) && (q.minN1 === undefined || (row.keys.n1 ?? 0) >= q.minN1);
  const clone = <T,>(v: unknown): T => JSON.parse(JSON.stringify(v)) as T;
  return {
    async get<T>(name: string, id: string) { const row = coll(name).get(id); return row ? clone<T>(row.doc) : null; },
    async set(name, id, doc, keys = {}) { if (clash(name, id, keys)) throw new ApiError('CONFLICT', 409); coll(name).set(id, { doc: clone(doc), keys: { ...keys } }); flush(); },
    async create(name, id, doc, keys = {}) { if (coll(name).has(id) || clash(name, id, keys)) return false; coll(name).set(id, { doc: clone(doc), keys: { ...keys } }); flush(); return true; },
    async del(name, id) { coll(name).delete(id); flush(); },
    async list<T>(name: string, q: Query = {}) {
      let rows = [...coll(name).values()].filter(r => match(r, q));
      if (q.order) { const dir = q.order === 'n1.desc' ? -1 : 1; rows = rows.sort((a, b) => ((a.keys.n1 ?? 0) - (b.keys.n1 ?? 0)) * dir); }
      return rows.slice(q.offset ?? 0, (q.offset ?? 0) + (q.limit ?? 100)).map(r => clone<T>(r.doc));
    },
    async count(name, q = {}) { return [...coll(name).values()].filter(r => match(r, q)).length; },
    async hit(key, windowMs) { const now = Date.now(); const cur = hits.get(key); if (!cur || cur.until < now) { hits.set(key, { n: 1, until: now + windowMs }); return 1; } cur.n++; return cur.n; },
    async blobPut(bucket: Bucket, key, bytes, contentType) { blobs.set(`${bucket}/${key}`, { bytes: bytes.slice(), contentType }); flush(); },
    async blobGet(bucket: Bucket, key) { return blobs.get(`${bucket}/${key}`) ?? null; },
    async blobDel(bucket: Bucket, key) { blobs.delete(`${bucket}/${key}`); flush(); },
    publicUrl,
  };
}

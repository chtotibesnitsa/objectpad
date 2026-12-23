import { createApp, type Handler } from '../../server/core/app.ts';
import { memoryStore } from '../../server/adapters/memory.ts';
import { seedPreview } from '../../server/core/seed.ts';
import type { Store } from '../../server/core/store.ts';
import { asset } from './asset';

/**
 * The preview backend, running in the browser tab. It is the same request handler the server runs, on an in-memory
 * store, in preview mode: images, 3D and launches are simulated and nothing leaves the device. Reloading starts over.
 * Only builds made with VITE_PP_LOCAL=1 include this file.
 */
/** Links the backend writes (invitations) point at this page when it has a real address. */
const ORIGIN = /^https?:/.test(window.location.origin) ? window.location.origin : 'https://preview.peoplepad';
let ready: Promise<Handler> | null = null;

function boot(): Promise<Handler> {
  const urls = new Map<string, string>();
  const base = memoryStore(undefined, key => key.startsWith('seed/') ? asset(`people/${key.slice(5)}`) : key === 'preview/subject.glb' ? asset('models/human-v1.glb') : urls.get(key) ?? '');
  const store: Store = {
    ...base,
    async blobPut(bucket, key, bytes, contentType) { await base.blobPut(bucket, key, bytes, contentType); if (bucket === 'public') urls.set(key, URL.createObjectURL(new Blob([bytes as BlobPart], { type: contentType }))); },
    async blobDel(bucket, key) { await base.blobDel(bucket, key); const u = urls.get(key); if (bucket === 'public' && u) { URL.revokeObjectURL(u); urls.delete(key); } },
  };
  const app = createApp(store, { PP_MOCK: '1', PP_CALLOUTS: import.meta.env.VITE_PP_CALLOUTS ?? '' });
  // A public preview starts empty: no invented people. Set VITE_PP_SEED=1 to fill the board with sample profiles.
  return import.meta.env.VITE_PP_SEED === '0' ? Promise.resolve(app) : seedPreview(store).then(() => app);
}
export const localFetch = async (path: string, init: RequestInit): Promise<Response> => (await (ready ??= boot()))(new Request(`${ORIGIN}${path}`, init));
/** A private photo as an object URL, for an <img>. */
export async function objectUrl(path: string, token: string | null): Promise<string | null> { const res = await localFetch(path, { method: 'GET', headers: token ? { Authorization: `Bearer ${token}` } : {} }); return res.ok ? URL.createObjectURL(await res.blob()) : null; }

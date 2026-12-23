import { ApiError } from './util.ts';
import type { Config } from './config.ts';
import type { Store } from './store.ts';
import type { User } from './auth.ts';
import { cleanHandle, validHandle, type Callout } from '../shared/types.ts';

interface CalloutDoc { handle: string; callers: number; state: 'open' | 'joined' | 'declined'; slug: string | null; createdAt: number }
const DAY = 86_400_000;
const idOf = (handle: string): string => handle.toLowerCase();
const keys = (d: CalloutDoc) => ({ k1: d.state, n1: d.callers });
const view = (d: CalloutDoc): Callout => ({ handle: d.handle, callers: d.callers, state: d.state === 'joined' ? 'joined' : 'open', slug: d.slug, createdAt: d.createdAt });

/**
 * A call-out is a public "we want this person here": an X handle and a count of the people who asked. It holds nothing
 * else about them. No picture is made, no 3D model, no coin. Those exist only after the owner of that X account signs
 * in with X and tokenizes themself, and the owner can take the call-out down for good.
 */
export async function callOut(store: Store, user: User, body: Record<string, unknown>): Promise<Callout> {
  const handle = cleanHandle(typeof body.handle === 'string' ? body.handle : ''); if (!validHandle(handle)) throw new ApiError('HANDLE_INVALID');
  if (await store.hit(`callout:${user.id}`, DAY) > 40) throw new ApiError('RATE_LIMITED', 429);
  const id = idOf(handle); const now = Date.now();
  let doc = await store.get<CalloutDoc>('callouts', id);
  if (doc?.state === 'declined') throw new ApiError('CALLOUT_CLOSED', 403);
  if (!doc) doc = { handle, callers: 0, state: 'open', slug: null, createdAt: now };
  // One voice per account: the caller record is insert-only, so a second call from the same account changes nothing.
  if (await store.create('callers', `${id}:${user.id}`, { handle: id, user: user.id, at: now }, { k1: id, k2: user.id, n1: now })) doc.callers += 1;
  await store.set('callouts', id, doc, keys(doc));
  return view(doc);
}

/** Open and answered call-outs, most wanted first. Handles the operator features (PP_CALLOUTS) are listed even with no callers yet. */
export async function listCallouts(cfg: Config, store: Store, limit = 40): Promise<Callout[]> {
  const docs = (await store.list<CalloutDoc>('callouts', { order: 'n1.desc', limit: 200 })); const seen = new Set(docs.map(d => idOf(d.handle)));
  const out = docs.filter(d => d.state !== 'declined').map(view);
  for (const h of cfg.callouts) if (!seen.has(idOf(h))) out.push({ handle: h, callers: 0, state: 'open', slug: null, createdAt: 0 });
  return out.slice(0, Math.max(1, Math.min(100, limit)));
}

/** The owner of the handle says no: the call-out disappears and cannot be made again. */
export async function declineCallout(store: Store, user: User, handle: string): Promise<void> {
  if (!user.x || idOf(user.x.handle) !== idOf(handle)) throw new ApiError('X_MISMATCH', 403);
  const id = idOf(handle); const doc = await store.get<CalloutDoc>('callouts', id) ?? { handle: user.x.handle, callers: 0, state: 'open' as const, slug: null, createdAt: Date.now() };
  doc.state = 'declined'; await store.set('callouts', id, doc, keys(doc));
}

/** Called when a person's page goes live: a call-out for their X handle now points at the real page. */
export async function answerCallout(store: Store, user: User, slug: string | null): Promise<void> {
  if (!user.x || !slug) return; const id = idOf(user.x.handle); const doc = await store.get<CalloutDoc>('callouts', id);
  if (!doc || doc.state === 'declined') return; doc.state = 'joined'; doc.slug = slug; await store.set('callouts', id, doc, keys(doc));
}

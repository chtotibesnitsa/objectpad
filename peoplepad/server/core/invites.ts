import { ApiError, randomHex, sha256 } from './util.ts';
import type { Config } from './config.ts';
import type { Store } from './store.ts';
import type { User } from './auth.ts';
import { addEvent, getPerson, newPerson, type PersonDoc } from './people.ts';
import { INVITE_TTL_MS, MAX_LAUNCHER_BPS, cleanHandle, validHandle, type InvitePreview } from '../shared/types.ts';

interface InviteDoc { id: string; handle: string; note: string; creator: string; creatorName: string; launcherBps: number; state: 'pending' | 'accepted' | 'declined'; createdAt: number; expiresAt: number; acceptedBy: string | null }
const DAY = 86_400_000;
const short = (wallet: string | null): string => (wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : 'a PeoplePad member');
const nameOf = (u: User): string => (u.x ? `@${u.x.handle}` : short(u.wallet));

/**
 * Invites are how someone else gets tokenized: the inviter names an X handle and nothing else. No face, model or coin
 * exists until the owner of that X account signs in, accepts and makes their own profile.
 */
export async function createInvite(store: Store, origin: string, user: User, body: Record<string, unknown>): Promise<{ token: string; url: string; handle: string }> {
  const handle = cleanHandle(typeof body.handle === 'string' ? body.handle : ''); if (!validHandle(handle)) throw new ApiError('HANDLE_INVALID');
  const note = typeof body.note === 'string' ? body.note.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  const bps = Number(body.launcherBps ?? 0); if (!Number.isInteger(bps) || bps < 0 || bps > MAX_LAUNCHER_BPS) throw new ApiError('BAD_REQUEST');
  if (user.x && user.x.handle.toLowerCase() === handle.toLowerCase()) throw new ApiError('INVITE_OWN');
  if (await store.hit(`invite:${user.id}`, DAY) > 25) throw new ApiError('RATE_LIMITED', 429);
  const token = randomHex(20); const now = Date.now();
  const doc: InviteDoc = { id: await sha256(`invite:${token}`), handle, note, creator: user.id, creatorName: nameOf(user), launcherBps: user.wallet ? bps : 0, state: 'pending', createdAt: now, expiresAt: now + INVITE_TTL_MS, acceptedBy: null };
  await store.set('invites', doc.id, doc, { k1: handle.toLowerCase(), k2: user.id, n1: now });
  return { token, url: `${origin}/i/${token}`, handle };
}
async function load(store: Store, token: string): Promise<InviteDoc> {
  if (!/^[a-f0-9]{40}$/.test(token)) throw new ApiError('INVITE_INVALID', 404);
  const doc = await store.get<InviteDoc>('invites', await sha256(`invite:${token}`)); if (!doc) throw new ApiError('INVITE_INVALID', 404); return doc;
}
const stateOf = (d: InviteDoc): InvitePreview['state'] => (d.state === 'pending' && d.expiresAt < Date.now() ? 'expired' : d.state);
export async function previewInvite(store: Store, token: string): Promise<InvitePreview> {
  const d = await load(store, token); return { handle: d.handle, note: d.note, invitedBy: d.creatorName, launcherBps: d.launcherBps, state: stateOf(d), expiresAt: d.expiresAt };
}
export async function listInvites(store: Store, user: User): Promise<{ handle: string; state: InvitePreview['state']; createdAt: number }[]> {
  return (await store.list<InviteDoc>('invites', { k2: user.id, order: 'n1.desc', limit: 50 })).map(d => ({ handle: d.handle, state: stateOf(d), createdAt: d.createdAt }));
}
/** Only the owner of the invited X account can answer. Accepting creates their own private draft; nothing is public yet. */
export async function answerInvite(cfg: Config, store: Store, user: User, token: string, accept: boolean): Promise<PersonDoc | null> {
  const d = await load(store, token); const state = stateOf(d);
  if (state === 'expired') throw new ApiError('INVITE_EXPIRED', 410); if (state !== 'pending') throw new ApiError('INVITE_USED', 409);
  if (d.creator === user.id) throw new ApiError('INVITE_OWN', 403);
  if (!user.x) throw new ApiError(cfg.mock || cfg.xClientId ? 'X_REQUIRED' : 'X_NOT_CONFIGURED', cfg.mock || cfg.xClientId ? 401 : 503);
  if (user.x.handle.toLowerCase() !== d.handle.toLowerCase()) throw new ApiError('X_MISMATCH', 403);
  if (!accept) { d.state = 'declined'; await store.set('invites', d.id, d, { k1: d.handle.toLowerCase(), k2: d.creator, n1: d.createdAt }); return null; }
  let person = await getPerson(store, user.id);
  if (!person || person.state === 'withdrawn') {
    const creator = await store.get<User>('users', d.creator);
    person = newPerson(user, 'invited', { userId: d.creator, wallet: creator?.wallet ?? null, name: d.creatorName }, creator?.wallet && d.launcherBps > 0 ? { mode: 'split', launcherBps: d.launcherBps } : { mode: 'self', launcherBps: 0 });
    await store.set('people', person.id, person, { k1: 'draft', n1: person.createdAt });
  }
  d.state = 'accepted'; d.acceptedBy = user.id; await store.set('invites', d.id, d, { k1: d.handle.toLowerCase(), k2: d.creator, n1: d.createdAt });
  await addEvent(store, { type: 'invite_accepted', slug: null, name: `@${d.handle}`, ticker: null, image: null });
  return person;
}

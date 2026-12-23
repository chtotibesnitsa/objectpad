import { ApiError, b64url, hmac, isAddress, randomHex, sha256, timingSafeEqual, tryFetch, unb64, utf8, uuid, verifyEd25519 } from './util.ts';
import type { Config } from './config.ts';
import type { Store } from './store.ts';

export interface XAccount { id: string; handle: string; name: string; avatar: string | null }
export interface User { id: string; wallet: string | null; x: XAccount | null; createdAt: number }

const SESSION_MS = 30 * 86_400_000; const NONCE_MS = 10 * 60_000;
const userKeys = (u: User) => ({ u1: u.wallet, u2: u.x ? `x:${u.x.id}` : null, n1: u.createdAt });

/** The signing secret comes from the environment, or is generated once and kept in storage. */
export async function secret(cfg: Config, store: Store): Promise<string> {
  if (cfg.sessionSecret.length >= 32) return cfg.sessionSecret;
  const saved = await store.get<{ value: string }>('kv', 'session-secret'); if (saved) return saved.value;
  const value = randomHex(48); await store.create('kv', 'session-secret', { value });
  return (await store.get<{ value: string }>('kv', 'session-secret'))?.value ?? value;
}
export async function issueToken(cfg: Config, store: Store, userId: string): Promise<string> {
  const payload = b64url(utf8(JSON.stringify({ u: userId, e: Date.now() + SESSION_MS })));
  return `v1.${payload}.${b64url(await hmac(await secret(cfg, store), payload))}`;
}
export async function userFromRequest(cfg: Config, store: Store, request: Request): Promise<User | null> {
  const header = request.headers.get('authorization') ?? ''; const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const [v, payload, sig] = token.split('.'); if (v !== 'v1' || !payload || !sig) return null;
  try {
    if (!timingSafeEqual(unb64(sig), await hmac(await secret(cfg, store), payload))) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64(payload))) as { u?: string; e?: number };
    if (typeof data.u !== 'string' || typeof data.e !== 'number' || data.e < Date.now()) return null;
    return await store.get<User>('users', data.u);
  } catch { return null; }
}
export async function requireUser(cfg: Config, store: Store, request: Request): Promise<User> { const user = await userFromRequest(cfg, store, request); if (!user) throw new ApiError('UNAUTHORIZED', 401); return user; }
export const isOperator = (cfg: Config, user: User | null): boolean => !!user?.wallet && cfg.operators.includes(user.wallet);

export function signInMessage(domain: string, uri: string, address: string, nonce: string, issuedAt: number): string {
  return `${domain} wants you to sign in with your Solana account:\n${address}\n\nSign in to PeoplePad. This does not move funds or approve any transaction.\n\nURI: ${uri}\nVersion: 1\nNonce: ${nonce}\nIssued At: ${new Date(issuedAt).toISOString()}`;
}
export async function walletNonce(store: Store, origin: string, address: unknown): Promise<{ nonce: string; message: string }> {
  if (!isAddress(address)) throw new ApiError('WALLET_INVALID');
  if (await store.hit(`nonce:${address}`, 60_000) > 12) throw new ApiError('RATE_LIMITED', 429);
  const nonce = randomHex(16); const issuedAt = Date.now(); const message = signInMessage(new URL(origin).host, origin, address, nonce, issuedAt);
  await store.set('nonces', nonce, { address, message, expires: issuedAt + NONCE_MS }, { n1: issuedAt + NONCE_MS });
  return { nonce, message };
}
/**
 * Completes a wallet sign-in. The nonce is single-use and bound to the address and the exact message the wallet signed.
 * If the caller is already signed in with X only, the wallet is attached to that account instead of making a new one.
 */
export async function walletSignIn(cfg: Config, store: Store, current: User | null, body: Record<string, unknown>): Promise<{ token: string; user: User }> {
  const { address, nonce, signature } = body;
  if (!isAddress(address) || typeof nonce !== 'string' || typeof signature !== 'string') throw new ApiError('BAD_REQUEST');
  const saved = await store.get<{ address: string; message: string; expires: number }>('nonces', nonce);
  await store.del('nonces', nonce);
  if (!saved || saved.address !== address || saved.expires < Date.now()) throw new ApiError('NONCE_EXPIRED');
  let sig: Uint8Array; try { sig = unb64(signature); } catch { throw new ApiError('SIGNATURE_INVALID'); }
  if (!await verifyEd25519(address, utf8(saved.message), sig)) throw new ApiError('SIGNATURE_INVALID');
  let user = (await store.list<User>('users', { u1: address, limit: 1 }))[0] ?? null;
  if (!user && current && !current.wallet) { user = { ...current, wallet: address }; await store.set('users', user.id, user, userKeys(user)); }
  if (!user) { user = { id: uuid(), wallet: address, x: null, createdAt: Date.now() }; if (!await store.create('users', user.id, user, userKeys(user))) user = (await store.list<User>('users', { u1: address, limit: 1 }))[0]; }
  if (!user) throw new ApiError('STORAGE', 503);
  return { token: await issueToken(cfg, store, user.id), user };
}

const challenge = async (verifier: string): Promise<string> => b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', utf8(verifier).buffer as ArrayBuffer)));
const safeReturn = (path: unknown): string => (typeof path === 'string' && /^\/[A-Za-z0-9/_\-?=&.]*$/.test(path) && !path.startsWith('//') ? path : '/tokenize');

/** Starts X sign-in (OAuth 2.0 with PKCE). Returns the URL to send the browser to. */
export async function xStart(cfg: Config, store: Store, origin: string, current: User | null, returnTo: unknown, mockHandle: unknown): Promise<{ url: string }> {
  const state = randomHex(24); const verifier = randomHex(48);
  await store.set('xstates', state, { verifier, userId: current?.id ?? null, returnTo: safeReturn(returnTo), expires: Date.now() + NONCE_MS }, { n1: Date.now() + NONCE_MS });
  if (cfg.mock) { const handle = typeof mockHandle === 'string' && /^[A-Za-z0-9_]{1,15}$/.test(mockHandle) ? mockHandle : 'preview_user'; return { url: `${origin}/api/auth/x/callback?state=${state}&code=mock-${handle}` }; }
  if (!cfg.xClientId) throw new ApiError('X_NOT_CONFIGURED', 503);
  const q = new URLSearchParams({ response_type: 'code', client_id: cfg.xClientId, redirect_uri: `${origin}/api/auth/x/callback`, scope: 'users.read tweet.read', state, code_challenge: await challenge(verifier), code_challenge_method: 'S256' });
  return { url: `https://x.com/i/oauth2/authorize?${q}` };
}
async function xProfile(cfg: Config, origin: string, code: string, verifier: string): Promise<XAccount> {
  if (cfg.mock && code.startsWith('mock-')) { const handle = code.slice(5); return { id: `mock-${await sha256(handle.toLowerCase()).then(h => h.slice(0, 12))}`, handle, name: handle, avatar: null }; }
  const basic = btoa(`${cfg.xClientId}:${cfg.xClientSecret}`);
  const tokenRes = await tryFetch('https://api.x.com/2/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cfg.xClientSecret ? { Authorization: `Basic ${basic}` } : {}) }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: `${origin}/api/auth/x/callback`, code_verifier: verifier, client_id: cfg.xClientId }) });
  if (!tokenRes?.ok) throw new ApiError('X_FAILED', 502);
  const access = (await tokenRes.json() as { access_token?: string }).access_token; if (!access) throw new ApiError('X_FAILED', 502);
  const meRes = await tryFetch('https://api.x.com/2/users/me?user.fields=profile_image_url,name,username', { headers: { Authorization: `Bearer ${access}` } });
  if (!meRes?.ok) throw new ApiError('X_FAILED', 502);
  const data = (await meRes.json() as { data?: { id?: string; username?: string; name?: string; profile_image_url?: string } }).data;
  if (!data?.id || !data.username) throw new ApiError('X_FAILED', 502);
  const avatar = typeof data.profile_image_url === 'string' && /^https:\/\/pbs\.twimg\.com\//.test(data.profile_image_url) ? data.profile_image_url.replace('_normal', '_400x400') : null;
  return { id: data.id, handle: data.username, name: (data.name ?? data.username).slice(0, 60), avatar };
}
/** Finishes X sign-in and returns where to send the browser, with a fresh session token in the URL fragment. */
export async function xCallback(cfg: Config, store: Store, origin: string, params: URLSearchParams): Promise<string> {
  const state = params.get('state') ?? ''; const code = params.get('code') ?? '';
  const saved = await store.get<{ verifier: string; userId: string | null; returnTo: string; expires: number }>('xstates', state);
  await store.del('xstates', state);
  const fail = (code: string): string => `${origin}/auth/x#error=${code}`;
  if (!saved || saved.expires < Date.now() || !code) return fail('X_FAILED');
  let account: XAccount; try { account = await xProfile(cfg, origin, code, saved.verifier); } catch { return fail('X_FAILED'); }
  const owner = (await store.list<User>('users', { u2: `x:${account.id}`, limit: 1 }))[0] ?? null;
  let user: User | null = saved.userId ? await store.get<User>('users', saved.userId) : null;
  if (user) {
    if (owner && owner.id !== user.id) return fail('X_TAKEN');
    user = { ...user, x: account }; await store.set('users', user.id, user, userKeys(user));
  } else if (owner) { user = { ...owner, x: account }; await store.set('users', user.id, user, userKeys(user)); }
  else { user = { id: uuid(), wallet: null, x: account, createdAt: Date.now() }; if (!await store.create('users', user.id, user, userKeys(user))) return fail('X_FAILED'); }
  return `${origin}/auth/x#token=${await issueToken(cfg, store, user.id)}&return=${encodeURIComponent(saved.returnTo)}`;
}

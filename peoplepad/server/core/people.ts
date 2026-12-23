import { ApiError, cleanJpeg, b64url, hmac, isAddress, randomHex, timingSafeEqual, unb64 } from './util.ts';
import type { Config } from './config.ts';
import type { Store } from './store.ts';
import type { User } from './auth.ts';
import { generateImage, screenPhoto } from './ai.ts';
import { meshCreate, meshDownload, meshStatus } from './mesh.ts';
import { createCoinTx, publishMetadata, sharingConfigTx, verifyTx } from './pump.ts';
import { sendFromTreasury } from './solana.ts';
import { answerCallout } from './callouts.ts';
import { GENESIS_SLOTS, MAX_LAUNCHER_BPS, MEDIA_KINDS, MODEL_ATTEMPTS, ROLES, SOL, shareholders, slugify, tickerOf, validTicker, type ActivityEvent, type CoinView, type FeeChoice, type MediaKind, type ModelState, type PersonDraft, type PersonState, type Role, type PhotoView, type PublicPerson, type Relationship } from '../shared/types.ts';

interface StoredPhoto { key: string; at: number; source: 'camera' | 'upload'; width: number; height: number }
interface StoredMedia { key: string; at: number; contentType: string }
interface StoredModel { state: ModelState; progress: number; source: MediaKind; providerId: string | null; key: string | null; attempts: number; error: string | null; startedAt: number; updatedAt: number }
export interface PersonDoc {
  id: string; state: PersonState; relationship: Relationship; slug: string | null; number: number | null;
  displayName: string; ticker: string; bio: string; role?: Role | null;
  consent: { adult: boolean; self: boolean; likeness: boolean; at: number } | null;
  photos: Partial<Record<PhotoView, StoredPhoto>>; media: Partial<Record<MediaKind, StoredMedia>>; coinImage: MediaKind;
  model: StoredModel | null; fee: FeeChoice;
  launcher: { userId: string; wallet: string | null; name: string } | null;
  pending: { mint: string; at: number; preview: boolean; cashback: boolean } | null;
  sponsored?: { at: number; sol: number; signature: string | null } | null;
  coin: CoinView | null; hiddenReason: string | null; createdAt: number; updatedAt: number; publishedAt: number | null;
}
const PHOTO_LIMIT = 3_500_000; const DAY = 86_400_000; const MODEL_TIMEOUT = 25 * 60_000;

const keys = (p: PersonDoc) => ({ u1: p.slug && (p.state === 'live' || p.state === 'hidden') ? `s:${p.slug}` : null, u2: p.ticker && (p.pending || p.coin) ? `t:${p.ticker}` : null, k1: p.state, n1: p.publishedAt ?? p.createdAt });
async function save(store: Store, p: PersonDoc): Promise<void> { p.updatedAt = Date.now(); await store.set('people', p.id, p, keys(p)); }

/** Short-lived signed link to a private photo, so the owner's browser can show it in an <img>. */
async function privateUrl(secret: string, key: string): Promise<string> { const e = Date.now() + 3_600_000; return `/api/private/${key}?e=${e}&s=${b64url(await hmac(secret, `${key}|${e}`))}`; }
export async function checkPrivateUrl(secret: string, key: string, e: string | null, s: string | null): Promise<boolean> {
  if (!e || !s || Number(e) < Date.now()) return false; try { return timingSafeEqual(unb64(s), await hmac(secret, `${key}|${e}`)); } catch { return false; }
}

export async function draftView(store: Store, secret: string, p: PersonDoc): Promise<PersonDraft> {
  const photos: PersonDraft['photos'] = {};
  for (const v of ['face', 'body'] as const) { const ph = p.photos[v]; if (ph) photos[v] = { at: ph.at, source: ph.source, url: await privateUrl(secret, ph.key) }; }
  const media: PersonDraft['media'] = {}; for (const k of MEDIA_KINDS) { const m = p.media[k]; if (m) media[k] = { url: store.publicUrl(m.key), at: m.at }; }
  return {
    id: p.id, state: p.state, relationship: p.relationship, slug: p.slug, displayName: p.displayName, ticker: p.ticker, bio: p.bio, role: p.role ?? null, consent: p.consent, photos, media, coinImage: p.coinImage,
    model: p.model ? { state: p.model.state, progress: p.model.progress, source: p.model.source, url: p.model.key ? store.publicUrl(p.model.key) : null, attemptsLeft: Math.max(0, MODEL_ATTEMPTS - p.model.attempts), error: p.model.error, updatedAt: p.model.updatedAt } : null,
    fee: p.fee, invitedBy: p.launcher ? { name: p.launcher.name, wallet: p.launcher.wallet } : null, sponsored: p.sponsored ?? null, coin: p.coin, createdAt: p.createdAt, updatedAt: p.updatedAt,
  };
}
export async function publicView(store: Store, p: PersonDoc): Promise<PublicPerson> {
  const user = await store.get<User>('users', p.id);
  const media: PublicPerson['media'] = {}; for (const k of MEDIA_KINDS) { const m = p.media[k]; if (m) media[k] = { url: store.publicUrl(m.key), at: m.at }; }
  return { slug: p.slug ?? '', displayName: p.displayName, ticker: p.ticker, bio: p.bio, role: p.role ?? null, relationship: p.relationship, x: user?.x ? { handle: user.x.handle, name: user.x.name, avatar: user.x.avatar } : null, wallet: user?.wallet ?? null, media, coinImage: p.coinImage, modelUrl: p.model?.state === 'ready' && p.model.key ? store.publicUrl(p.model.key) : null, coin: p.coin, publishedAt: p.publishedAt ?? p.createdAt, number: p.number ?? 0 };
}

export const getPerson = (store: Store, userId: string): Promise<PersonDoc | null> => store.get<PersonDoc>('people', userId);
async function mine(store: Store, user: User, editable = true): Promise<PersonDoc> {
  const p = await getPerson(store, user.id); if (!p || p.state === 'withdrawn') throw new ApiError('NOT_FOUND', 404);
  if (editable && p.state !== 'draft') throw new ApiError('ALREADY_LIVE', 409); return p;
}
const needConsent = (p: PersonDoc): void => { if (!p.consent?.adult || !p.consent.self || !p.consent.likeness) throw new ApiError('CONSENT_REQUIRED', 409); };

export function newPerson(user: User, relationship: Relationship, launcher: PersonDoc['launcher'], fee: FeeChoice): PersonDoc {
  const name = user.x?.name ?? ''; const now = Date.now();
  return { id: user.id, state: 'draft', relationship, slug: null, number: null, displayName: name.slice(0, 40), ticker: name ? tickerOf(user.x?.handle ?? name) : '', bio: '', role: null, consent: null, photos: {}, media: {}, coinImage: 'portrait', model: null, fee, launcher, pending: null, coin: null, hiddenReason: null, createdAt: now, updatedAt: now, publishedAt: null };
}
/** Starts (or returns) the caller's own profile draft. One person per account. */
export async function startSelf(store: Store, user: User): Promise<PersonDoc> {
  const existing = await getPerson(store, user.id);
  if (existing && existing.state !== 'withdrawn') return existing;
  const p = newPerson(user, 'self', null, { mode: 'self', launcherBps: 0 });
  await store.set('people', p.id, p, keys(p)); return p;
}

export async function updatePerson(store: Store, user: User, body: Record<string, unknown>): Promise<PersonDoc> {
  const p = await mine(store, user);
  if (body.displayName !== undefined) { const v = typeof body.displayName === 'string' ? body.displayName.replace(/\s+/g, ' ').trim() : ''; if (v.length < 2 || v.length > 40) throw new ApiError('NAME_INVALID'); p.displayName = v; }
  if (body.ticker !== undefined) { const v = typeof body.ticker === 'string' ? body.ticker.replace(/^\$/, '').toUpperCase() : ''; if (!validTicker(v)) throw new ApiError('TICKER_INVALID'); p.ticker = v; }
  if (body.bio !== undefined) { const v = typeof body.bio === 'string' ? body.bio.trim() : ''; if (v.length > 280) throw new ApiError('BIO_INVALID'); p.bio = v; }
  if (body.role !== undefined) { const r = body.role === null ? null : ROLES.find(x => x.id === body.role)?.id; if (r === undefined) throw new ApiError('BAD_REQUEST'); p.role = r; }
  if (body.coinImage !== undefined) { const k = MEDIA_KINDS.find(m => m === body.coinImage); if (!k) throw new ApiError('BAD_REQUEST'); p.coinImage = k; }
  if (body.fee !== undefined) {
    const f = body.fee as { mode?: unknown; launcherBps?: unknown } | null; const mode = (['self', 'split', 'cashback'] as const).find(m => m === f?.mode); if (!mode) throw new ApiError('BAD_REQUEST');
    const bps = Number(f?.launcherBps ?? 0); if (!Number.isInteger(bps) || bps < 0 || bps > MAX_LAUNCHER_BPS) throw new ApiError('BAD_REQUEST');
    // Sharing with an inviter only makes sense when someone invited this person and has a wallet to receive it.
    p.fee = mode === 'split' && p.launcher?.wallet ? { mode, launcherBps: bps } : { mode: mode === 'split' ? 'self' : mode, launcherBps: 0 };
  }
  await save(store, p); return p;
}
export async function giveConsent(store: Store, user: User, body: Record<string, unknown>): Promise<PersonDoc> {
  const p = await mine(store, user);
  if (body.adult !== true || body.self !== true || body.likeness !== true) throw new ApiError('CONSENT_REQUIRED');
  p.consent = { adult: true, self: true, likeness: true, at: Date.now() }; await save(store, p); return p;
}

/** Stores one source photo: metadata stripped, content-screened, private to its owner. */
export async function putPhoto(cfg: Config, store: Store, user: User, view: string, raw: Uint8Array, source: string | null): Promise<PersonDoc> {
  const p = await mine(store, user); needConsent(p);
  const v = (['face', 'body'] as const).find(x => x === view); if (!v) throw new ApiError('BAD_REQUEST');
  if (raw.length > PHOTO_LIMIT) throw new ApiError('IMAGE_TOO_LARGE', 413);
  if (await store.hit(`photo:${user.id}`, DAY) > 40) throw new ApiError('RATE_LIMITED', 429);
  const image = cleanJpeg(raw); if (Math.min(image.width, image.height) < 480 || image.width * image.height > 9_000_000) throw new ApiError('IMAGE_INVALID');
  await screenPhoto(cfg, image.bytes, v);
  const key = `u/${p.id}/${v}-${randomHex(8)}.jpg`; await store.blobPut('private', key, image.bytes, 'image/jpeg');
  const old = p.photos[v]; p.photos[v] = { key, at: Date.now(), source: source === 'camera' ? 'camera' : 'upload', width: image.width, height: image.height };
  await save(store, p); if (old) await store.blobDel('private', old.key); return p;
}

/** Generates one likeness image from the person's own photos. Budgets protect the image credits. */
export async function makeMedia(cfg: Config, store: Store, user: User, kind: string): Promise<PersonDoc> {
  const p = await mine(store, user); needConsent(p);
  const k = MEDIA_KINDS.find(m => m === kind); if (!k) throw new ApiError('BAD_REQUEST');
  const face = p.photos.face; if (!face) throw new ApiError('PHOTO_REQUIRED', 409);
  if (!cfg.mock && !cfg.gatewayKey) throw new ApiError('IMAGES_NOT_CONFIGURED', 503);
  if (await store.hit(`img:${user.id}`, DAY) > cfg.limits.userImagesPerDay) throw new ApiError('IMAGE_BUDGET', 429);
  if (await store.hit('img:all', DAY) > cfg.limits.imagesPerDay) throw new ApiError('IMAGE_BUDGET', 429);
  const sources: Uint8Array[] = [];
  const faceBlob = await store.blobGet('private', face.key); if (!faceBlob) throw new ApiError('PHOTO_REQUIRED', 409); sources.push(faceBlob.bytes);
  if (k !== 'portrait' && p.photos.body) { const b = await store.blobGet('private', p.photos.body.key); if (b) sources.push(b.bytes); }
  const image = await generateImage(cfg, k, sources);
  const ext = image.contentType === 'image/png' ? 'png' : image.contentType === 'image/webp' ? 'webp' : 'jpg';
  const key = `p/${p.id}/${k}-${randomHex(12)}.${ext}`; await store.blobPut('public', key, image.bytes, image.contentType);
  const fresh = await mine(store, user); const old = fresh.media[k]; fresh.media[k] = { key, at: Date.now(), contentType: image.contentType };
  await save(store, fresh); if (old) await store.blobDel('public', old.key); return fresh;
}

export async function startModel(cfg: Config, store: Store, user: User, body: Record<string, unknown>): Promise<PersonDoc> {
  // The 3D double can be built or rebuilt after launch too: it never changes the coin.
  const p = await mine(store, user, false); needConsent(p); if (p.state !== 'draft' && p.state !== 'live') throw new ApiError('FORBIDDEN', 403);
  const source = MEDIA_KINDS.find(m => m === body.source) ?? 'body'; const media = p.media[source]; if (!media) throw new ApiError('MODEL_SOURCE_MISSING', 409);
  if (p.model && (p.model.state === 'queued' || p.model.state === 'generating')) throw new ApiError('MODEL_ACTIVE', 409);
  const attempts = p.model?.attempts ?? 0; if (attempts >= MODEL_ATTEMPTS) throw new ApiError('MODEL_ATTEMPTS_USED', 409);
  if (!cfg.mock && !cfg.meshyKey) throw new ApiError('MESH_NOT_CONFIGURED', 503);
  if (await store.hit('mesh:all', DAY) > cfg.limits.modelsPerDay) throw new ApiError('MESH_BUDGET', 429);
  const blob = await store.blobGet('public', media.key); if (!blob) throw new ApiError('MODEL_SOURCE_MISSING', 409);
  const providerId = await meshCreate(cfg, blob.bytes, blob.contentType);
  const now = Date.now(); const oldKey = p.model?.key ?? null;
  p.model = { state: 'queued', progress: 0, source, providerId, key: null, attempts: attempts + 1, error: null, startedAt: now, updatedAt: now };
  await save(store, p); if (oldKey) await store.blobDel('public', oldKey); return p;
}
/** Advances a running 3D build from the provider's real status. Called whenever the owner's page polls. */
export async function pollModel(cfg: Config, store: Store, user: User): Promise<PersonDoc> {
  const p = await mine(store, user, false); const m = p.model;
  if (!m || !m.providerId || (m.state !== 'queued' && m.state !== 'generating')) return p;
  const fail = async (error: string, refund: boolean) => { m.state = 'failed'; m.error = error; if (refund) m.attempts = Math.max(0, m.attempts - 1); m.updatedAt = Date.now(); await save(store, p); return p; };
  if (Date.now() - m.startedAt > MODEL_TIMEOUT) return fail('The 3D engine took too long. Try again.', true);
  let task; try { task = await meshStatus(cfg, m.providerId, m.startedAt); } catch { return p; }
  if (task.status === 'FAILED' || task.status === 'CANCELED') return fail('The 3D engine could not build this one. Try again.', true);
  if (task.status !== 'SUCCEEDED') { m.state = task.status === 'PENDING' ? 'queued' : 'generating'; m.progress = Math.min(99, task.progress); m.updatedAt = Date.now(); await save(store, p); return p; }
  const key = `p/${p.id}/model-${randomHex(12)}.glb`;
  if (cfg.mock) { m.key = 'preview/subject.glb'; m.state = 'ready'; m.progress = 100; m.updatedAt = Date.now(); await save(store, p); return p; }
  if (!task.glb) return fail('The 3D engine returned no model. Try again.', true);
  let bytes: Uint8Array; try { bytes = await meshDownload(task.glb); } catch { return fail('The 3D model could not be saved. Try again.', true); }
  await store.blobPut('public', key, bytes, 'model/gltf-binary');
  m.key = key; m.state = 'ready'; m.progress = 100; m.updatedAt = Date.now(); await save(store, p); return p;
}

const describe = (p: PersonDoc, origin: string): string => `${p.bio ? `${p.bio} ` : ''}${p.displayName} tokenized themselves on PeoplePad. ${origin}/p/${p.slug ?? slugify(p.displayName)}`.slice(0, 500);
async function claimSlug(store: Store, p: PersonDoc, user: User): Promise<void> {
  const base = slugify(user.x?.handle ?? p.displayName);
  for (let i = 0; i < 8; i++) {
    p.slug = i === 0 ? base : `${base}-${i === 7 ? randomHex(3) : i + 1}`;
    const taken = await store.list<PersonDoc>('people', { u1: `s:${p.slug}`, limit: 1 }); if (!taken.length || taken[0].id === p.id) return;
  }
}

/**
 * The treasury covers the cost of creating this person's coin by sending a small, fixed amount of SOL to their wallet.
 * Once per person, only for a finished draft, only for an account that proved an X identity, and inside a daily budget.
 * The person's wallet still creates the coin, so they stay its creator and keep the creator fees.
 */
export async function sponsorLaunch(cfg: Config, store: Store, user: User): Promise<PersonDoc> {
  const p = await mine(store, user); needConsent(p);
  if (!user.wallet) throw new ApiError('WALLET_REQUIRED', 409);
  if (!cfg.mock && !cfg.treasuryKey) throw new ApiError('SPONSOR_OFF', 503);
  if (p.sponsored) throw new ApiError('SPONSOR_USED', 409);
  if (!cfg.mock && !user.x) throw new ApiError('X_REQUIRED', 401);
  if (p.displayName.length < 2 || !validTicker(p.ticker) || !p.media[p.coinImage]) throw new ApiError('NOT_READY', 409);
  if (await store.hit('sponsor:day', DAY) > cfg.sponsorsPerDay) throw new ApiError('SPONSOR_BUDGET', 429);
  // Marked before sending, so a retry or a second tab can never be paid twice.
  p.sponsored = { at: Date.now(), sol: cfg.sponsorLamports / SOL, signature: null }; await save(store, p);
  if (!cfg.mock) {
    try { p.sponsored.signature = await sendFromTreasury(cfg, user.wallet, BigInt(cfg.sponsorLamports)); }
    catch (e) { p.sponsored = null; await save(store, p); throw e; }
    await save(store, p);
  }
  return p;
}

/**
 * Step 1 of a launch: checks the draft is complete, reserves the ticker, publishes the coin metadata and asks pump.fun
 * to build the create transaction. The person's own wallet is the coin's creator, so pump.fun pays creator fees to them.
 */
export async function prepareLaunch(cfg: Config, store: Store, origin: string, user: User, body: Record<string, unknown>): Promise<{ transaction: string | null; mint: string; preview: boolean }> {
  const p = await mine(store, user); needConsent(p);
  if (!user.wallet) throw new ApiError('WALLET_REQUIRED', 409);
  if (p.displayName.length < 2) throw new ApiError('NAME_INVALID'); if (!validTicker(p.ticker)) throw new ApiError('TICKER_INVALID');
  const image = p.media[p.coinImage]; if (!image) throw new ApiError('NOT_READY', 409);
  if (!cfg.mock && !cfg.launchEnabled) throw new ApiError('LAUNCH_NOT_CONFIGURED', 503);
  if (await store.hit(`launch:${user.id}`, 3_600_000) > 12) throw new ApiError('RATE_LIMITED', 429);
  const buy = Number(body.initialBuySol ?? 0); if (!Number.isFinite(buy) || buy < 0 || buy > 20) throw new ApiError('BAD_REQUEST');
  const clash = await store.list<PersonDoc>('people', { u2: `t:${p.ticker}`, limit: 1 }); if (clash.length && clash[0].id !== p.id) throw new ApiError('TICKER_TAKEN', 409);
  await claimSlug(store, p, user);
  const cashback = p.fee.mode === 'cashback';
  p.pending = { mint: '', at: Date.now(), preview: cfg.mock, cashback };
  try { await save(store, p); } catch (e) { if (e instanceof ApiError && e.code === 'CONFLICT') throw new ApiError('TICKER_TAKEN', 409); throw e; }
  const blob = await store.blobGet('public', image.key); if (!blob) throw new ApiError('NOT_READY', 409);
  const uri = await publishMetadata(cfg, origin, p.id, { name: p.displayName, symbol: p.ticker, description: describe(p, origin), image: { bytes: blob.bytes, contentType: blob.contentType, url: store.publicUrl(image.key) }, website: `${origin}/p/${p.slug}`, twitter: user.x ? `https://x.com/${user.x.handle}` : null });
  const tx = await createCoinTx(cfg, { user: user.wallet, name: p.displayName.slice(0, 32), symbol: p.ticker, uri, solLamports: BigInt(Math.round(buy * SOL)), cashback });
  p.pending = { mint: tx.mint, at: Date.now(), preview: tx.preview, cashback }; await save(store, p);
  return tx;
}
/** Step 2: the wallet has signed and sent. Confirms the transaction on Solana, then publishes the profile. */
export async function confirmLaunch(cfg: Config, store: Store, user: User, body: Record<string, unknown>): Promise<PersonDoc> {
  const p = await mine(store, user); const pending = p.pending; if (!pending?.mint || !user.wallet) throw new ApiError('NOT_READY', 409);
  const signature = typeof body.signature === 'string' ? body.signature : '';
  const state = await verifyTx(cfg, signature, user.wallet, [pending.mint]);
  if (state === 'pending') throw new ApiError('LAUNCH_NOT_CONFIRMED', 409);
  if (state === 'failed') throw new ApiError('LAUNCH_FAILED', 422);
  const now = Date.now(); const taken = await store.count('people', { k1: 'live' });
  p.coin = { mint: pending.mint, name: p.displayName, symbol: p.ticker, state: 'live', signature: pending.preview ? null : signature, createdAt: now, fees: pending.cashback ? 'cashback' : 'creator', sharing: null, sharingSignature: null, ...(pending.preview ? { preview: true } : {}) };
  p.pending = null; p.state = 'live'; p.publishedAt = now; p.number = taken + 1;
  await save(store, p);
  // Source photos are no longer needed once the profile is live.
  for (const v of ['face', 'body'] as const) { const ph = p.photos[v]; if (ph) await store.blobDel('private', ph.key); }
  p.photos = {}; await save(store, p);
  await addEvent(store, { type: 'launch', slug: p.slug, name: p.displayName, ticker: p.ticker, image: p.media[p.coinImage] ? store.publicUrl(p.media[p.coinImage]!.key) : null });
  await answerCallout(store, user, p.slug);
  return p;
}
/** The split this person's coin should use, or null when pump.fun's default (everything to the creator) already matches. */
export function splitFor(cfg: Config, p: PersonDoc, wallet: string) { return p.coin?.fees === 'cashback' ? null : shareholders(wallet, p.fee, p.launcher?.wallet ?? null, { wallet: cfg.platformWallet, bps: cfg.platformBps }); }
export async function prepareFees(cfg: Config, store: Store, user: User): Promise<{ transaction: string | null; shareholders: { address: string; bps: number }[] }> {
  const p = await mine(store, user, false); if (!p.coin || !user.wallet) throw new ApiError('NOT_READY', 409);
  const split = splitFor(cfg, p, user.wallet); if (!split || p.coin.sharing) throw new ApiError('FEES_NOT_NEEDED', 409);
  const tx = await sharingConfigTx(cfg, p.coin.mint, user.wallet, split); return { transaction: tx.transaction, shareholders: split };
}
export async function confirmFees(cfg: Config, store: Store, user: User, body: Record<string, unknown>): Promise<PersonDoc> {
  const p = await mine(store, user, false); if (!p.coin || !user.wallet) throw new ApiError('NOT_READY', 409);
  const split = splitFor(cfg, p, user.wallet); if (!split) throw new ApiError('FEES_NOT_NEEDED', 409);
  const signature = typeof body.signature === 'string' ? body.signature : '';
  const state = await verifyTx(cfg, signature, user.wallet, [p.coin.mint]);
  if (state === 'pending') throw new ApiError('LAUNCH_NOT_CONFIRMED', 409); if (state === 'failed') throw new ApiError('LAUNCH_FAILED', 422);
  p.coin = { ...p.coin, fees: 'shared', sharing: split, sharingSignature: p.coin.preview ? null : signature }; await save(store, p); return p;
}

/** Removes the profile and every stored image and model. A coin that is already on-chain cannot be removed. */
export async function withdraw(store: Store, user: User): Promise<void> {
  const p = await getPerson(store, user.id); if (!p) return;
  for (const v of ['face', 'body'] as const) { const ph = p.photos[v]; if (ph) await store.blobDel('private', ph.key); }
  for (const k of MEDIA_KINDS) { const m = p.media[k]; if (m) await store.blobDel('public', m.key); }
  if (p.model?.key && !p.model.key.startsWith('preview/')) await store.blobDel('public', p.model.key);
  if (p.state === 'draft') { await store.del('people', p.id); return; }
  p.state = 'withdrawn'; p.photos = {}; p.media = {}; p.model = null; p.bio = ''; await save(store, p);
}

export async function addEvent(store: Store, e: Omit<ActivityEvent, 'id' | 'at'>): Promise<void> { const at = Date.now(); const id = `${at}-${randomHex(4)}`; await store.set('events', id, { ...e, id, at }, { k1: e.type, n1: at }).catch(() => undefined); }
export const listEvents = (store: Store): Promise<ActivityEvent[]> => store.list<ActivityEvent>('events', { order: 'n1.desc', limit: 20 });
export const listDocs = (store: Store, limit: number, offset: number): Promise<PersonDoc[]> => store.list<PersonDoc>('people', { k1: 'live', order: 'n1.desc', limit: Math.min(60, Math.max(1, limit || 24)), offset: Math.max(0, offset || 0) });
export async function personBySlug(store: Store, slug: string): Promise<PersonDoc | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null; const p = (await store.list<PersonDoc>('people', { u1: `s:${slug}`, limit: 1 }))[0]; return p && p.state === 'live' ? p : null;
}
export async function report(store: Store, slug: string, body: Record<string, unknown>, ip: string): Promise<void> {
  const p = await personBySlug(store, slug); if (!p) throw new ApiError('NOT_FOUND', 404);
  const reason = typeof body.reason === 'string' ? body.reason.trim() : ''; if (reason.length < 10 || reason.length > 1000) throw new ApiError('REPORT_INVALID');
  if (await store.hit(`report:${ip}`, 3_600_000) > 5) throw new ApiError('RATE_LIMITED', 429);
  const at = Date.now(); await store.set('reports', `${at}-${randomHex(4)}`, { personId: p.id, slug, reason, at, contact: typeof body.contact === 'string' ? body.contact.slice(0, 120) : null }, { k1: p.id, n1: at });
}
export async function setHidden(store: Store, id: string, hidden: boolean, reason: string): Promise<void> {
  const p = await store.get<PersonDoc>('people', id); if (!p || (p.state !== 'live' && p.state !== 'hidden')) throw new ApiError('NOT_FOUND', 404);
  p.state = hidden ? 'hidden' : 'live'; p.hiddenReason = hidden ? reason.slice(0, 200) : null; await save(store, p);
}
export async function genesis(store: Store): Promise<{ slots: number; taken: number }> { return { slots: GENESIS_SLOTS, taken: Math.min(GENESIS_SLOTS, await store.count('people', { k1: 'live' })) }; }
export { isAddress };

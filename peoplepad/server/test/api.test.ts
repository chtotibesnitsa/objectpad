import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createApp } from '../core/app.ts';
import { memoryStore } from '../adapters/memory.ts';
import { b58, b64, cleanJpeg, isAddress, unb58 } from '../core/util.ts';
import { shareholders, slugify, tickerOf } from '../shared/types.ts';
import { seedPreview } from '../core/seed.ts';
import { previewUrl, simCandles } from '../core/sim.ts';
import { addressOf, transferTx } from '../core/solana.ts';

const FACE = new Uint8Array(readFileSync(new URL('./fixtures/face.jpg', import.meta.url)));
const ORIGIN = 'http://localhost:8090';

async function wallet() {
  const pair = await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const address = b58(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
  return { address, sign: async (message: string) => b64(new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, pair.privateKey, new TextEncoder().encode(message)))) };
}
function client(env: Record<string, string> = {}) {
  const app = createApp(memoryStore(), { PP_MOCK: '1', ...env });
  const call = async (method: string, path: string, opts: { token?: string; body?: unknown; bytes?: Uint8Array; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) }; if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    let body: BodyInit | undefined; if (opts.bytes) { body = opts.bytes as BodyInit; headers['content-type'] = 'image/jpeg'; } else if (opts.body !== undefined) { body = JSON.stringify(opts.body); headers['content-type'] = 'application/json'; }
    const res = await app(new Request(`${ORIGIN}/api${path}`, { method, headers, body, redirect: 'manual' }));
    const type = res.headers.get('content-type') ?? ''; return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() as any : null };
  };
  const signIn = async (token?: string) => {
    const w = await wallet(); const n = await call('POST', '/auth/nonce', { body: { address: w.address } }); assert.equal(n.status, 200);
    const r = await call('POST', '/auth/wallet', { token, body: { address: w.address, nonce: n.data.nonce, signature: await w.sign(n.data.message) } }); assert.equal(r.status, 200);
    return { ...w, token: r.data.token as string, me: r.data.me };
  };
  const xSignIn = async (handle: string, token?: string) => {
    const start = await call('POST', '/auth/x/start', { token, body: { handle, returnTo: '/tokenize' } }); assert.equal(start.status, 200);
    const cb = await call('GET', new URL(start.data.url).pathname.replace('/api', '') + new URL(start.data.url).search); assert.equal(cb.status, 302);
    const hash = new URLSearchParams(new URL(cb.headers.get('location')!).hash.slice(1)); return { token: hash.get('token'), error: hash.get('error') };
  };
  return { call, signIn, xSignIn };
}

test('pure rules', () => {
  assert.equal(tickerOf('Dana'), 'DANA'); assert.equal(tickerOf('Maria Garcia Lopez'), 'MARIA'); assert.equal(tickerOf('Bartholomew Jones'), 'BJ'); assert.equal(tickerOf(''), 'YOU');
  assert.equal(slugify('  Jane  Doe! '), 'jane-doe');
  const a = b58(new Uint8Array(32).fill(1)); const l = b58(new Uint8Array(32).fill(2)); const pl = b58(new Uint8Array(32).fill(3));
  assert.equal(shareholders(a, { mode: 'self', launcherBps: 0 }, null, { wallet: null, bps: 0 }), null);
  const split = shareholders(a, { mode: 'split', launcherBps: 1500 }, l, { wallet: pl, bps: 1000 })!;
  assert.deepEqual(split, [{ address: a, bps: 7500 }, { address: l, bps: 1500 }, { address: pl, bps: 1000 }]);
  assert.equal(split.reduce((n, s) => n + s.bps, 0), 10_000);
  assert.equal(shareholders(a, { mode: 'split', launcherBps: 9000 }, l, { wallet: null, bps: 0 })![1].bps, 2000, 'launcher share is capped');
  assert.equal(shareholders(a, { mode: 'self', launcherBps: 0 }, null, { wallet: a, bps: 1000 }), null, 'platform equal to the person collapses');
  assert.ok(isAddress(a)); assert.equal(unb58(a).length, 32); assert.ok(!isAddress('0x1234')); assert.ok(!isAddress('abc'));
});

test('jpeg metadata is removed', () => {
  assert.ok(Buffer.from(FACE).includes('TestCam'), 'fixture carries EXIF');
  const out = cleanJpeg(FACE); assert.equal(out.width, 720); assert.equal(out.height, 960);
  assert.ok(!Buffer.from(out.bytes).includes('TestCam')); assert.ok(!Buffer.from(out.bytes).includes('Exif')); assert.ok(out.bytes.length < FACE.length);
  assert.throws(() => cleanJpeg(new Uint8Array([1, 2, 3, 4])));
});

test('wallet sign-in: nonce is single-use and bound to the wallet', async () => {
  const { call } = client(); const w = await wallet(); const other = await wallet();
  const n = await call('POST', '/auth/nonce', { body: { address: w.address } });
  assert.match(n.data.message, /wants you to sign in with your Solana account/);
  const bad = await call('POST', '/auth/wallet', { body: { address: w.address, nonce: n.data.nonce, signature: await other.sign(n.data.message) } });
  assert.equal(bad.status, 400); assert.equal(bad.data.error, 'SIGNATURE_INVALID');
  const replay = await call('POST', '/auth/wallet', { body: { address: w.address, nonce: n.data.nonce, signature: await w.sign(n.data.message) } });
  assert.equal(replay.data.error, 'NONCE_EXPIRED', 'a failed attempt burns the nonce');
  assert.equal((await call('GET', '/me')).status, 401);
  assert.equal((await call('GET', '/me', { token: 'v1.e30.AAAA' })).status, 401);
});

test('tokenize yourself end to end (preview providers)', async () => {
  const { call, signIn } = client({ PP_PLATFORM_WALLET: b58(new Uint8Array(32).fill(9)) }); const u = await signIn(); const t = u.token;
  assert.equal(u.me.person, null);
  let p = (await call('POST', '/me/person', { token: t })).data; assert.equal(p.state, 'draft');
  assert.equal((await call('PUT', '/me/person/photos/face', { token: t, bytes: FACE })).data.error, 'CONSENT_REQUIRED');
  assert.equal((await call('POST', '/me/person/consent', { token: t, body: { adult: true, self: true } })).data.error, 'CONSENT_REQUIRED');
  await call('POST', '/me/person/consent', { token: t, body: { adult: true, self: true, likeness: true } });
  assert.equal((await call('POST', '/me/person/media/portrait', { token: t })).data.error, 'PHOTO_REQUIRED');
  assert.equal((await call('PUT', '/me/person/photos/face', { token: t, bytes: new Uint8Array([1, 2, 3]) })).data.error, 'IMAGE_INVALID');
  p = (await call('PUT', '/me/person/photos/face', { token: t, bytes: FACE, headers: { 'x-source': 'camera' } })).data; assert.equal(p.photos.face.source, 'camera');
  const photo = await call('GET', p.photos.face.url.replace('/api', '')); assert.equal(photo.status, 200);
  assert.equal((await call('GET', p.photos.face.url.replace('/api', '').replace(/s=.*/, 's=AAAA'))).status, 404, 'private photo needs a valid signature');
  for (const kind of ['portrait', 'body', 'cartoon']) p = (await call('POST', `/me/person/media/${kind}`, { token: t })).data;
  assert.ok(p.media.portrait.url.startsWith('/media/p/')); assert.ok(p.media.cartoon);
  assert.equal((await call('PATCH', '/me/person', { token: t, body: { ticker: 'toolongticker' } })).data.error, 'TICKER_INVALID');
  p = (await call('PATCH', '/me/person', { token: t, body: { displayName: 'Jane Doe', ticker: '$jane', bio: 'Builder.', coinImage: 'cartoon', fee: { mode: 'split', launcherBps: 1000 } } })).data;
  assert.equal(p.ticker, 'JANE'); assert.equal(p.fee.mode, 'self', 'no inviter, so nothing to split with');
  p = (await call('POST', '/me/person/model', { token: t, body: { source: 'body' } })).data; assert.equal(p.model.state, 'queued');
  assert.equal((await call('POST', '/me/person/model', { token: t, body: { source: 'body' } })).data.error, 'MODEL_ACTIVE');
  const launch = (await call('POST', '/me/person/launch', { token: t, body: { initialBuySol: 0.1 } })).data; assert.ok(isAddress(launch.mint)); assert.equal(launch.preview, true);
  assert.equal((await call('GET', '/people')).data.people.length, 0, 'nothing is public before the launch confirms');
  p = (await call('POST', '/me/person/launch/confirm', { token: t, body: { signature: 'preview' } })).data;
  assert.equal(p.state, 'live'); assert.equal(p.slug, 'jane-doe'); assert.equal(p.coin.symbol, 'JANE'); assert.equal(p.coin.preview, true); assert.deepEqual(p.photos, {}, 'source photos are deleted at launch');
  const fees = (await call('GET', '/me/person/fees', { token: t })).data; assert.equal(fees.needed, true); assert.equal(fees.shareholders[0].bps, 9000);
  await call('POST', '/me/person/fees', { token: t }); p = (await call('POST', '/me/person/fees/confirm', { token: t, body: { signature: 'preview' } })).data; assert.equal(p.coin.fees, 'shared');
  const pub = (await call('GET', '/people/jane-doe')).data; assert.equal(pub.person.displayName, 'Jane Doe'); assert.equal(pub.person.wallet, u.address); assert.equal(pub.person.number, 1);
  assert.equal((await call('GET', '/status')).data.genesis.taken, 1);
  assert.equal((await call('GET', '/activity')).data.events[0].type, 'launch');
  const meta = (await call('GET', `/meta/${p.id}.json`)).data; assert.equal(meta.symbol, 'JANE'); assert.ok(meta.image.startsWith('http'));
  // A second person cannot take the same ticker.
  const v = await signIn(); await call('POST', '/me/person', { token: v.token }); await call('POST', '/me/person/consent', { token: v.token, body: { adult: true, self: true, likeness: true } });
  await call('PUT', '/me/person/photos/face', { token: v.token, bytes: FACE }); await call('POST', '/me/person/media/portrait', { token: v.token });
  await call('PATCH', '/me/person', { token: v.token, body: { displayName: 'Jane Doe', ticker: 'JANE' } });
  assert.equal((await call('POST', '/me/person/launch', { token: v.token, body: {} })).data.error, 'TICKER_TAKEN');
  await call('PATCH', '/me/person', { token: v.token, body: { ticker: 'JANE2' } }); await call('POST', '/me/person/launch', { token: v.token, body: {} });
  const second = (await call('POST', '/me/person/launch/confirm', { token: v.token, body: { signature: 'preview' } })).data; assert.equal(second.slug, 'jane-doe-2');
  // Reports and withdrawal.
  assert.equal((await call('POST', '/people/jane-doe/report', { body: { reason: 'short' } })).data.error, 'REPORT_INVALID');
  assert.equal((await call('POST', '/people/jane-doe/report', { body: { reason: 'This profile is not the person it claims to be.' } })).status, 200);
  assert.equal((await call('GET', '/admin/reports', { token: t })).status, 403);
  await call('DELETE', '/me/person', { token: t }); assert.equal((await call('GET', '/people/jane-doe')).status, 404);
  assert.equal((await call('GET', '/me', { token: t })).data.person, null);
});

test('nothing launches without real providers when preview is off', async () => {
  const { call, signIn } = client({ PP_MOCK: '0' }); const u = await signIn(); const t = u.token;
  const s = (await call('GET', '/status')).data; assert.equal(s.preview, false); assert.deepEqual(s.providers, { images: false, vision: false, mesh: false, x: false, launch: false, ipfs: false });
  await call('POST', '/me/person', { token: t }); await call('POST', '/me/person/consent', { token: t, body: { adult: true, self: true, likeness: true } });
  const up = await call('PUT', '/me/person/photos/face', { token: t, bytes: FACE }); assert.equal(up.status, 503); assert.equal(up.data.error, 'IMAGES_NOT_CONFIGURED', 'photos are refused when they cannot be screened');
  assert.equal((await call('POST', '/auth/x/start', { token: t, body: {} })).data.error, 'X_NOT_CONFIGURED');
});

test('invites: only the invited X account can accept, and nothing exists before that', async () => {
  const { call, signIn, xSignIn } = client(); const inviter = await signIn();
  assert.equal((await call('POST', '/invites', { token: inviter.token, body: { handle: 'not a handle!' } })).data.error, 'HANDLE_INVALID');
  const inv = (await call('POST', '/invites', { token: inviter.token, body: { handle: '@Satoshi', note: 'You should be here.', launcherBps: 1500 } })).data; assert.match(inv.url, /\/i\/[a-f0-9]{40}$/);
  const preview = (await call('GET', `/invites/${inv.token}`)).data; assert.equal(preview.handle, 'Satoshi'); assert.equal(preview.state, 'pending'); assert.equal(preview.launcherBps, 1500);
  assert.equal((await call('GET', '/people')).data.people.length, 0);
  assert.equal((await call('POST', `/invites/${inv.token}/accept`)).status, 401);
  assert.equal((await call('POST', `/invites/${inv.token}/accept`, { token: inviter.token })).data.error, 'INVITE_OWN');
  const stranger = await signIn(); assert.equal((await call('POST', `/invites/${inv.token}/accept`, { token: stranger.token })).data.error, 'X_REQUIRED');
  const wrong = await xSignIn('someone_else'); assert.equal((await call('POST', `/invites/${inv.token}/accept`, { token: wrong.token! })).data.error, 'X_MISMATCH');
  const right = await xSignIn('satoshi'); const accepted = (await call('POST', `/invites/${inv.token}/accept`, { token: right.token! })).data;
  assert.equal(accepted.person.relationship, 'invited'); assert.equal(accepted.person.state, 'draft'); assert.equal(accepted.person.fee.mode, 'split'); assert.equal(accepted.person.fee.launcherBps, 1500); assert.equal(accepted.person.invitedBy.wallet, inviter.address);
  assert.equal((await call('POST', `/invites/${inv.token}/accept`, { token: right.token! })).data.error, 'INVITE_USED');
  // The invited person links a wallet to the same account, then can lower the inviter's share before launching.
  const linked = await signIn(right.token!); assert.equal(linked.me.x.handle, 'satoshi'); assert.equal(linked.me.person.relationship, 'invited');
  const p = (await call('PATCH', '/me/person', { token: linked.token, body: { fee: { mode: 'split', launcherBps: 500 } } })).data; assert.equal(p.fee.launcherBps, 500);
  assert.equal((await call('PATCH', '/me/person', { token: linked.token, body: { fee: { mode: 'split', launcherBps: 5000 } } })).data.error, 'BAD_REQUEST');
  // An X account can only belong to one profile.
  const taken = await xSignIn('satoshi', inviter.token); assert.equal(taken.error, 'X_TAKEN');
});

test('preview board: seeded people, simulated quotes, and a role only from the allowed list', async () => {
  const store = memoryStore(undefined, previewUrl); await seedPreview(store); await seedPreview(store);
  const app = createApp(store, { PP_MOCK: '1' }); const get = async (path: string) => (await app(new Request(`${ORIGIN}/api${path}`))).json() as Promise<any>;
  const board = await get('/people?limit=60');
  assert.equal(board.people.length, 16, 'seeding twice must not double the board');
  for (const p of board.people) {
    assert.ok(p.role, 'every seeded person has a role'); assert.match(p.media.portrait.url, /^\/people\/\d\d\.jpg$/); assert.equal(p.coin.preview, true);
    const q = board.quotes[p.slug]; assert.ok(q && q.capUsd > 0 && Number.isFinite(q.change24h) && q.spark.length === 24);
  }
  const one = await get(`/people/${board.people[0].slug}`); assert.equal(one.market.source, 'preview');
  const candles = (await get(`/people/${board.people[0].slug}/candles`)).candles; assert.equal(candles.length, 288);
  assert.deepEqual(simCandles('abc', 1_700_000_000_000), simCandles('abc', 1_700_000_000_000), 'the simulated series is a pure function of mint and time');

  // A real (non-preview) server never invents a market.
  const real = createApp(memoryStore(), {}); const empty = await (await real(new Request(`${ORIGIN}/api/people`))).json() as any;
  assert.deepEqual(empty.people, []); assert.deepEqual(empty.quotes, {});

  const c = client(); const me = await c.signIn(); await c.call('POST', '/me/person', { token: me.token });
  assert.equal((await c.call('POST', '/me/person/consent', { token: me.token, body: { adult: true, self: true, likeness: true } })).status, 200);
  assert.equal((await c.call('PATCH', '/me/person', { token: me.token, body: { role: 'wizard' } })).status, 400);
  const ok = await c.call('PATCH', '/me/person', { token: me.token, body: { role: 'trader' } }); assert.equal(ok.status, 200); assert.equal(ok.data.role, 'trader');
  assert.equal((await c.call('PATCH', '/me/person', { token: me.token, body: { role: null } })).data.role, null);
});

test('call-outs: a handle and a count, one voice per account, and the owner can close it for good', async () => {
  const c = client({ PP_CALLOUTS: 'featured_one,@featured_two,not a handle' });
  assert.equal((await c.call('POST', '/callouts', { body: { handle: 'someone' } })).status, 401, 'calling out needs an account');
  const a = await c.signIn(); const b = await c.signIn();
  assert.equal((await c.call('POST', '/callouts', { token: a.token, body: { handle: 'no spaces allowed' } })).data.error, 'HANDLE_INVALID');
  assert.equal((await c.call('POST', '/callouts', { token: a.token, body: { handle: '@Grace_H' } })).data.callers, 1);
  assert.equal((await c.call('POST', '/callouts', { token: a.token, body: { handle: 'grace_h' } })).data.callers, 1, 'the same account counts once');
  assert.equal((await c.call('POST', '/callouts', { token: b.token, body: { handle: 'GRACE_H' } })).data.callers, 2);
  const list = (await c.call('GET', '/callouts')).data.callouts;
  assert.deepEqual(list.map((x: any) => [x.handle, x.callers, x.state]), [['Grace_H', 2, 'open'], ['featured_one', 0, 'open'], ['featured_two', 0, 'open']]);
  assert.deepEqual(Object.keys(list[0]).sort(), ['callers', 'createdAt', 'handle', 'slug', 'state'], 'a call-out carries nothing else about the person');
  assert.deepEqual((await c.call('GET', '/people')).data.people, [], 'a call-out creates no page');

  // Someone else cannot close it; the owner of the X account can, and then it cannot be reopened.
  const other = await c.xSignIn('someone_else'); assert.equal((await c.call('DELETE', '/callouts/grace_h', { token: other.token! })).status, 403);
  const grace = await c.xSignIn('grace_h'); assert.equal((await c.call('DELETE', '/callouts/grace_h', { token: grace.token! })).status, 200);
  assert.equal((await c.call('GET', '/callouts')).data.callouts.some((x: any) => x.handle.toLowerCase() === 'grace_h'), false);
  assert.equal((await c.call('POST', '/callouts', { token: a.token, body: { handle: 'grace_h' } })).data.error, 'CALLOUT_CLOSED');
});

test('treasury transfer: the signed bytes match what @solana/web3.js builds', async () => {
  const web3 = await import('@solana/web3.js');
  const from = web3.Keypair.generate(); const to = web3.Keypair.generate().publicKey; const blockhash = b58(crypto.getRandomValues(new Uint8Array(32)));
  const ref = new web3.Transaction({ feePayer: from.publicKey, recentBlockhash: blockhash }).add(web3.SystemProgram.transfer({ fromPubkey: from.publicKey, toPubkey: to, lamports: 30_000_000 }));
  ref.sign(from);
  for (const secret of [b58(from.secretKey), b58(from.secretKey.slice(0, 32))]) {
    const ours = await transferTx(secret, to.toBase58(), 30_000_000n, blockhash);
    assert.equal(ours.transaction, b64(new Uint8Array(ref.serialize())));
    assert.equal(ours.from, from.publicKey.toBase58()); assert.equal(await addressOf(secret), from.publicKey.toBase58());
    assert.equal(ours.signature, b58(new Uint8Array(ref.signature!)));
  }
  await assert.rejects(transferTx('not-a-key', to.toBase58(), 1n, blockhash));
});

test('treasury-paid launch: off without a key, once per person, and never for an unfinished draft', async () => {
  const real = client({ PP_MOCK: '' }); const r = await real.signIn(); await real.call('POST', '/me/person', { token: r.token }); await real.call('POST', '/me/person/consent', { token: r.token, body: { adult: true, self: true, likeness: true } });
  assert.equal((await real.call('GET', '/status')).data.sponsor.enabled, false);
  assert.equal((await real.call('POST', '/me/person/sponsor', { token: r.token })).data.error, 'SPONSOR_OFF');

  const c = client(); const u = await c.signIn(); const t = u.token; assert.equal((await c.call('GET', '/status')).data.sponsor.enabled, true);
  await c.call('POST', '/me/person', { token: t }); await c.call('POST', '/me/person/consent', { token: t, body: { adult: true, self: true, likeness: true } });
  assert.equal((await c.call('POST', '/me/person/sponsor', { token: t })).data.error, 'NOT_READY', 'no picture, name or ticker yet');
  await c.call('PUT', '/me/person/photos/face', { token: t, bytes: FACE, headers: { 'x-source': 'camera' } }); await c.call('POST', '/me/person/media/portrait', { token: t });
  await c.call('PATCH', '/me/person', { token: t, body: { displayName: 'Ada Byron', ticker: 'ADA' } });
  const paid = await c.call('POST', '/me/person/sponsor', { token: t }); assert.equal(paid.status, 200); assert.equal(paid.data.sponsored.sol, 0.03); assert.equal(paid.data.sponsored.signature, null, 'a preview sends nothing');
  assert.equal((await c.call('POST', '/me/person/sponsor', { token: t })).data.error, 'SPONSOR_USED');
});

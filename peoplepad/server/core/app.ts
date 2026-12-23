import { ApiError, SECURITY_HEADERS, isAddress, json, readBytes, readJson } from './util.ts';
import { loadConfig, type Config, type Env } from './config.ts';
import type { Store } from './store.ts';
import { isOperator, requireUser, secret as sessionSecret, userFromRequest, walletNonce, walletSignIn, xCallback, xStart, type User } from './auth.ts';
import * as people from './people.ts';
import { answerInvite, createInvite, listInvites, previewInvite } from './invites.ts';
import { balance, candles, market, quotes, swapTx } from './pump.ts';
import { simCandles, simMarket } from './sim.ts';
import { callOut, declineCallout, listCallouts } from './callouts.ts';
import { ERRORS, SOL, type Me, type Status } from '../shared/types.ts';

export type Handler = (request: Request) => Promise<Response>;

/** The site origin a request belongs to: the configured one, or the forwarded host when none is set. */
function originOf(cfg: Config, request: Request): string {
  if (cfg.origin) return cfg.origin;
  const url = new URL(request.url); const host = request.headers.get('x-forwarded-host') ?? url.host; const proto = request.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '');
  return `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : proto}://${host}`;
}
const ipOf = (request: Request): string => (request.headers.get('x-forwarded-for') ?? 'local').split(',')[0].trim().slice(0, 60);

/**
 * PeoplePad API as one fetch handler. It has no runtime dependencies, so the same code is served by the Supabase Edge
 * Function in production and by the Vite dev server locally. Paths are relative to /api.
 */
export function createApp(store: Store, env: Env): Handler {
  const cfg = loadConfig(env);
  let secretCache: string | null = null;
  const secret = async (): Promise<string> => (secretCache ??= await sessionSecret(cfg, store));
  const draft = async (p: people.PersonDoc) => people.draftView(store, await secret(), p);
  const me = async (user: User): Promise<Me> => { const p = await people.getPerson(store, user.id); return { id: user.id, wallet: user.wallet, x: user.x ? { handle: user.x.handle, name: user.x.name, avatar: user.x.avatar } : null, operator: isOperator(cfg, user), person: p && p.state !== 'withdrawn' ? await draft(p) : null }; };

  async function route(request: Request, path: string, url: URL): Promise<Response> {
    const m = request.method; const seg = path.split('/').filter(Boolean); const [a, b, c, d] = seg;
    const is = (method: string, pattern: string): boolean => m === method && path === pattern;
    const origin = originOf(cfg, request);

    if (is('GET', '/status')) {
      const status: Status = {
        preview: cfg.mock,
        providers: { images: cfg.mock || !!cfg.gatewayKey, vision: cfg.mock || !!cfg.gatewayKey, mesh: cfg.mock || !!cfg.meshyKey, x: cfg.mock || !!cfg.xClientId, launch: cfg.mock || cfg.launchEnabled, ipfs: !!cfg.pinataJwt },
        platform: { wallet: cfg.platformWallet, bps: cfg.platformBps }, people: await store.count('people', { k1: 'live' }), genesis: await people.genesis(store), coin: cfg.coin, links: { x: cfg.xUrl },
        sponsor: { enabled: cfg.mock || !!cfg.treasuryKey, sol: cfg.sponsorLamports / SOL },
      };
      return json(status, 200, { 'Cache-Control': 'public, max-age=15' });
    }

    // Sign-in
    if (is('POST', '/auth/nonce')) return json(await walletNonce(store, origin, (await readJson(request)).address));
    if (is('POST', '/auth/wallet')) { const r = await walletSignIn(cfg, store, await userFromRequest(cfg, store, request), await readJson(request)); return json({ token: r.token, me: await me(r.user) }); }
    if (is('POST', '/auth/x/start')) { const body = await readJson(request); return json(await xStart(cfg, store, origin, await userFromRequest(cfg, store, request), body.returnTo, body.handle)); }
    if (is('GET', '/auth/x/callback')) return new Response(null, { status: 302, headers: { Location: await xCallback(cfg, store, origin, url.searchParams), ...SECURITY_HEADERS } });
    if (is('GET', '/me')) return json(await me(await requireUser(cfg, store, request)));

    // The caller's own profile
    if (a === 'me' && b === 'person') {
      const user = await requireUser(cfg, store, request);
      if (m === 'POST' && !c) return json(await draft(await people.startSelf(store, user)));
      if (m === 'PATCH' && !c) return json(await draft(await people.updatePerson(store, user, await readJson(request))));
      if (m === 'DELETE' && !c) { await people.withdraw(store, user); return json({ ok: true }); }
      if (m === 'POST' && c === 'consent') return json(await draft(await people.giveConsent(store, user, await readJson(request))));
      if (m === 'PUT' && c === 'photos' && d) return json(await draft(await people.putPhoto(cfg, store, user, d, await readBytes(request, 3_600_000), request.headers.get('x-source'))));
      if (m === 'POST' && c === 'media' && d) return json(await draft(await people.makeMedia(cfg, store, user, d)));
      if (m === 'POST' && c === 'model') return json(await draft(await people.startModel(cfg, store, user, await readJson(request))));
      if (m === 'GET' && c === 'model') return json(await draft(await people.pollModel(cfg, store, user)));
      if (m === 'POST' && c === 'sponsor') return json(await draft(await people.sponsorLaunch(cfg, store, user)));
      if (m === 'POST' && c === 'launch' && !d) return json(await people.prepareLaunch(cfg, store, origin, user, await readJson(request)));
      if (m === 'POST' && c === 'launch' && d === 'confirm') return json(await draft(await people.confirmLaunch(cfg, store, user, await readJson(request))));
      if (m === 'GET' && c === 'fees') { const p = await people.getPerson(store, user.id); const split = p?.coin && user.wallet ? people.splitFor(cfg, p, user.wallet) : null; return json({ needed: !!split && !p?.coin?.sharing, shareholders: split }); }
      if (m === 'POST' && c === 'fees' && !d) return json(await people.prepareFees(cfg, store, user));
      if (m === 'POST' && c === 'fees' && d === 'confirm') return json(await draft(await people.confirmFees(cfg, store, user, await readJson(request))));
    }
    if (m === 'GET' && a === 'private' && seg.length >= 2) {
      const key = seg.slice(1).join('/'); if (!/^u\/[0-9a-f-]{36}\/(face|body)-[0-9a-f]{16}\.jpg$/.test(key) || !await people.checkPrivateUrl(await secret(), key, url.searchParams.get('e'), url.searchParams.get('s'))) throw new ApiError('NOT_FOUND', 404);
      const blob = await store.blobGet('private', key); if (!blob) throw new ApiError('NOT_FOUND', 404);
      return new Response(blob.bytes as BodyInit, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=600', 'X-Content-Type-Options': 'nosniff' } });
    }

    // Public directory
    if (is('GET', '/people')) {
      const docs = await people.listDocs(store, Number(url.searchParams.get('limit') ?? 24), Number(url.searchParams.get('offset') ?? 0));
      return json({ people: await Promise.all(docs.map(d => people.publicView(store, d))), quotes: await quotes(cfg, store, docs) }, 200, { 'Cache-Control': cfg.mock ? 'no-store' : 'public, max-age=10' });
    }
    if (a === 'people' && b) {
      const p = await people.personBySlug(store, b); if (!p) throw new ApiError('NOT_FOUND', 404);
      // A preview coin has no chain behind it: preview builds show a simulated market, clearly marked as such.
      const sim = !!p.coin?.preview && cfg.mock;
      if (m === 'GET' && !c) return json({ person: await people.publicView(store, p), market: !p.coin ? null : sim ? simMarket(p.coin.mint) : p.coin.preview ? null : await market(cfg, store, p.coin.mint) }, 200, { 'Cache-Control': 'public, max-age=10' });
      if (m === 'GET' && c === 'candles') return json({ candles: !p.coin ? [] : sim ? simCandles(p.coin.mint) : p.coin.preview ? [] : await candles(cfg, store, p.coin.mint) }, 200, { 'Cache-Control': 'public, max-age=20' });
      if (m === 'POST' && c === 'report') { await people.report(store, b, await readJson(request), ipOf(request)); return json({ ok: true }); }
    }
    if (is('GET', '/activity')) return json({ events: await people.listEvents(store) }, 200, { 'Cache-Control': 'public, max-age=10' });
    if (m === 'GET' && a === 'meta' && b && /^[0-9a-f-]{36}\.json$/.test(b)) {
      const p = await store.get<people.PersonDoc>('people', b.slice(0, 36)); const image = p?.media[p.coinImage]; if (!p || !image || (!p.pending && !p.coin)) throw new ApiError('NOT_FOUND', 404);
      const user = await store.get<User>('users', p.id); const src = store.publicUrl(image.key);
      return json({ name: p.displayName, symbol: p.ticker, description: `${p.bio ? `${p.bio} ` : ''}${p.displayName} tokenized themselves on PeoplePad.`.slice(0, 500), image: src.startsWith('http') ? src : `${origin}${src}`, showName: true, createdOn: 'https://pump.fun', website: `${origin}/p/${p.slug}`, ...(user?.x ? { twitter: `https://x.com/${user.x.handle}` } : {}) }, 200, { 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' });
    }
    if (is('GET', '/treasury')) { const lamports = cfg.platformWallet && !cfg.mock ? await balance(cfg, cfg.platformWallet) : null; return json({ wallet: cfg.platformWallet, bps: cfg.platformBps, sol: lamports === null ? null : lamports / SOL }, 200, { 'Cache-Control': 'public, max-age=30' }); }

    // Trading: pump.fun builds the swap, the wallet signs it.
    if (is('POST', '/trade')) {
      const user = await requireUser(cfg, store, request); if (!user.wallet) throw new ApiError('WALLET_REQUIRED', 409);
      const body = await readJson(request); const side = body.side === 'sell' ? 'sell' : 'buy'; if (!isAddress(body.mint)) throw new ApiError('BAD_REQUEST');
      let amount: bigint; try { amount = BigInt(String(body.amount)); } catch { throw new ApiError('BAD_REQUEST'); }
      if (await store.hit(`trade:${user.id}`, 60_000) > 30) throw new ApiError('RATE_LIMITED', 429);
      return json(await swapTx(cfg, body.mint, user.wallet, side, amount, Number(body.slippagePct ?? 3)));
    }

    // Invitations
    if (is('POST', '/invites')) return json(await createInvite(store, origin, await requireUser(cfg, store, request), await readJson(request)));
    if (is('GET', '/invites')) return json({ invites: await listInvites(store, await requireUser(cfg, store, request)) });
    if (a === 'invites' && b) {
      if (m === 'GET' && !c) return json(await previewInvite(store, b));
      if (m === 'POST' && (c === 'accept' || c === 'decline')) { const p = await answerInvite(cfg, store, await requireUser(cfg, store, request), b, c === 'accept'); return json({ person: p ? await draft(p) : null }); }
    }

    // Call-outs: a public ask for someone to join. Only a handle and a count.
    if (is('GET', '/callouts')) return json({ callouts: await listCallouts(cfg, store, Number(url.searchParams.get('limit') ?? 40)) }, 200, { 'Cache-Control': 'public, max-age=10' });
    if (is('POST', '/callouts')) return json(await callOut(store, await requireUser(cfg, store, request), await readJson(request)));
    if (m === 'DELETE' && a === 'callouts' && b && !c) { await declineCallout(store, await requireUser(cfg, store, request), b); return json({ ok: true }); }

    // Operators
    if (a === 'admin') {
      const user = await requireUser(cfg, store, request); if (!isOperator(cfg, user)) throw new ApiError('FORBIDDEN', 403);
      if (is('GET', '/admin/reports')) return json({ reports: await store.list('reports', { order: 'n1.desc', limit: 100 }) });
      if (m === 'POST' && b === 'people' && c && d === 'hide') { const body = await readJson(request); await people.setHidden(store, c, body.hidden !== false, typeof body.reason === 'string' ? body.reason : ''); return json({ ok: true }); }
    }
    throw new ApiError('NOT_FOUND', 404);
  }

  return async (request: Request): Promise<Response> => {
    const url = new URL(request.url);
    // Served at /api/* locally and at /functions/v1/pp/* on Supabase.
    const path = url.pathname.replace(/^.*?\/(api|pp)(?=\/|$)/, '').replace(/\/+$/, '') || '/';
    try { return await route(request, path, url); }
    catch (error) {
      if (error instanceof ApiError) return json({ error: error.code, message: ERRORS[error.code] ?? 'Something went wrong. Nothing was saved.' }, error.status);
      console.error('peoplepad.unhandled', path, error instanceof Error ? error.message : String(error));
      return json({ error: 'INTERNAL', message: 'Something went wrong on our side. Nothing was saved.' }, 500);
    }
  };
}

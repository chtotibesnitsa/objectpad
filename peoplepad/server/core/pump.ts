import { ApiError, b58, isAddress, tryFetch, unb64 } from './util.ts';
import type { Config } from './config.ts';
import type { Store } from './store.ts';
import { NATIVE_MINT, type Candle, type Market, type Quote, type Shareholder } from '../shared/types.ts';
import { quoteFrom, simQuote } from './sim.ts';

/**
 * pump.fun integration. Transactions are built by pump.fun's own agent API (fun-block.pump.fun) and signed in the
 * person's wallet; this server never holds a user key and never signs for a user.
 */
async function pumpPost(cfg: Config, path: string, body: Record<string, unknown>, failure: string): Promise<Record<string, unknown>> {
  const res = await tryFetch(`${cfg.pumpApi}${path}`, { method: 'POST', timeout: 25_000, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ ...body, encoding: 'base64' }) });
  if (!res?.ok) { console.warn('peoplepad.pump.http', path, res?.status ?? 0, res ? (await res.text().catch(() => '')).slice(0, 200) : 'transport'); throw new ApiError(failure, 502); }
  const data: unknown = await res.json().catch(() => null);
  if (!data || typeof data !== 'object' || typeof (data as { transaction?: unknown }).transaction !== 'string') throw new ApiError(failure, 502);
  try { if (unb64((data as { transaction: string }).transaction).length < 64) throw new Error('short'); } catch { throw new ApiError(failure, 502); }
  return data as Record<string, unknown>;
}

export interface CreateArgs { user: string; name: string; symbol: string; uri: string; solLamports: bigint; cashback: boolean }
/** Create + optional first buy. pump.fun generates the mint keypair and partially signs; the wallet co-signs and sends. */
export async function createCoinTx(cfg: Config, a: CreateArgs): Promise<{ transaction: string | null; mint: string; preview: boolean }> {
  if (cfg.mock) return { transaction: null, mint: b58(crypto.getRandomValues(new Uint8Array(32))), preview: true };
  if (!cfg.launchEnabled) throw new ApiError('LAUNCH_NOT_CONFIGURED', 503);
  const data = await pumpPost(cfg, '/agents/create-coin', { user: a.user, creator: a.user, name: a.name, symbol: a.symbol, uri: a.uri, solLamports: a.solLamports.toString(), mayhemMode: false, cashback: a.cashback, tokenizedAgent: false }, 'LAUNCH_FAILED');
  if (!isAddress(data.mintPublicKey)) throw new ApiError('LAUNCH_FAILED', 502);
  return { transaction: data.transaction as string, mint: data.mintPublicKey, preview: false };
}
/** Fee sharing config: up to 10 shareholders, basis points summing to exactly 10,000. Signed by the coin's creator. */
export async function sharingConfigTx(cfg: Config, mint: string, user: string, shareholders: Shareholder[]): Promise<{ transaction: string | null }> {
  if (shareholders.length < 1 || shareholders.length > 10 || shareholders.reduce((n, s) => n + s.bps, 0) !== 10_000 || shareholders.some(s => !isAddress(s.address) || !Number.isInteger(s.bps) || s.bps <= 0)) throw new ApiError('BAD_REQUEST');
  if (cfg.mock) return { transaction: null };
  const data = await pumpPost(cfg, '/agents/sharing-config', { mint, user, shareholders }, 'LAUNCH_FAILED');
  return { transaction: data.transaction as string };
}
export async function swapTx(cfg: Config, mint: string, user: string, side: 'buy' | 'sell', amount: bigint, slippagePct: number): Promise<{ transaction: string | null; expectedOut: string | null }> {
  if (amount <= 0n) throw new ApiError('BAD_REQUEST');
  if (cfg.mock) return { transaction: null, expectedOut: null };
  const data = await pumpPost(cfg, '/agents/swap', { inputMint: side === 'buy' ? NATIVE_MINT : mint, outputMint: side === 'buy' ? mint : NATIVE_MINT, amount: amount.toString(), user, slippagePct: Math.min(50, Math.max(0.1, slippagePct)) }, 'TRADE_FAILED');
  const info = data.pumpMintInfo as { expectedOutAmount?: unknown } | undefined;
  return { transaction: data.transaction as string, expectedOut: typeof info?.expectedOutAmount === 'string' ? info.expectedOutAmount : null };
}

export async function rpc<T>(cfg: Config, method: string, params: unknown[]): Promise<T | null> {
  const res = await tryFetch(cfg.rpcUrl, { method: 'POST', timeout: 15_000, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  if (!res?.ok) return null;
  const data = await res.json().catch(() => null) as { result?: T } | null; return data?.result ?? null;
}
/**
 * Checks on Solana that `signature` is a confirmed, successful transaction signed by `wallet` that touches every account
 * in `accounts`. Returns 'pending' while the network has not confirmed it yet.
 */
export async function verifyTx(cfg: Config, signature: string, wallet: string, accounts: string[]): Promise<'confirmed' | 'pending' | 'failed'> {
  if (cfg.mock) return 'confirmed';
  if (!/^[1-9A-HJ-NP-Za-km-z]{64,88}$/.test(signature)) return 'failed';
  const tx = await rpc<{ meta: { err: unknown } | null; transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[] } } }>(cfg, 'getTransaction', [signature, { encoding: 'jsonParsed', commitment: 'confirmed', maxSupportedTransactionVersion: 0 }]);
  if (!tx) return 'pending';
  if (tx.meta?.err) return 'failed';
  const keys = tx.transaction.message.accountKeys;
  if (!keys.some(k => k.pubkey === wallet && k.signer)) return 'failed';
  return accounts.every(a => keys.some(k => k.pubkey === a)) ? 'confirmed' : 'failed';
}
export async function balance(cfg: Config, address: string): Promise<number | null> {
  const r = await rpc<{ value: number }>(cfg, 'getBalance', [address, { commitment: 'confirmed' }]); return r ? r.value : null;
}

/** Coin metadata JSON in pump.fun's shape. Pinned to IPFS when a Pinata key is set, otherwise served from this site. */
export async function publishMetadata(cfg: Config, origin: string, id: string, meta: { name: string; symbol: string; description: string; image: { bytes: Uint8Array; contentType: string; url: string }; website: string; twitter: string | null }): Promise<string> {
  const doc = (image: string) => ({ name: meta.name, symbol: meta.symbol, description: meta.description, image, showName: true, createdOn: 'https://pump.fun', website: meta.website, ...(meta.twitter ? { twitter: meta.twitter } : {}) });
  if (cfg.pinataJwt && !cfg.mock) {
    const pin = async (blob: Blob, name: string): Promise<string | null> => {
      const form = new FormData(); form.append('network', 'public'); form.append('name', name); form.append('file', blob, name);
      const res = await tryFetch('https://uploads.pinata.cloud/v3/files', { method: 'POST', timeout: 45_000, headers: { Authorization: `Bearer ${cfg.pinataJwt}` }, body: form });
      if (!res?.ok) { console.warn('peoplepad.pinata.http', res?.status ?? 0); return null; }
      const cid = (await res.json().catch(() => null) as { data?: { cid?: string } } | null)?.data?.cid; return typeof cid === 'string' && /^[A-Za-z0-9]{40,80}$/.test(cid) ? cid : null;
    };
    const ext = meta.image.contentType === 'image/png' ? 'png' : meta.image.contentType === 'image/webp' ? 'webp' : 'jpg';
    const imageCid = await pin(new Blob([meta.image.bytes as BlobPart], { type: meta.image.contentType }), `${meta.symbol}.${ext}`);
    const metaCid = imageCid ? await pin(new Blob([JSON.stringify(doc(`https://ipfs.io/ipfs/${imageCid}`))], { type: 'application/json' }), `${meta.symbol}.json`) : null;
    if (metaCid) return `https://ipfs.io/ipfs/${metaCid}`;
  }
  return `${origin}/api/meta/${id}.json`;
}

const num = (v: unknown): number | null => { const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN; return Number.isFinite(n) ? n : null; };
const CURVE_TOKENS = 793_100_000_000_000; const VIRTUAL_START = 1_073_000_000_000_000;

/** Live market data for a coin: pump.fun's coin record first, GeckoTerminal for volume once it is indexed. Cached 20 s. */
export async function market(cfg: Config, store: Store, mint: string): Promise<Market> {
  const empty: Market = { mint, priceUsd: null, marketCapUsd: null, volume24hUsd: null, curve: null, graduated: false, holders: null, updatedAt: Date.now(), source: 'none' };
  if (cfg.mock || !isAddress(mint)) return empty;
  const cached = await store.get<Market>('cache', `market:${mint}`); if (cached && Date.now() - cached.updatedAt < 20_000) return cached;
  const out: Market = { ...empty };
  const [pumpRes, geckoRes] = await Promise.all([
    tryFetch(`${cfg.pumpDataApi}/coins-v2/${mint}`, { timeout: 8_000, headers: { Accept: 'application/json' } }),
    tryFetch(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}`, { timeout: 8_000, headers: { Accept: 'application/json' } }),
  ]);
  if (pumpRes?.ok) {
    const c = await pumpRes.json().catch(() => null) as Record<string, unknown> | null;
    if (c && c.mint === mint) {
      const cap = num(c.usd_market_cap); const supply = num(c.total_supply); const vtr = num(c.virtual_token_reserves); const real = num(c.real_token_reserves);
      out.marketCapUsd = cap; out.priceUsd = cap !== null && supply ? cap / (supply / 1e6) : null; out.graduated = c.complete === true;
      out.curve = out.graduated ? 1 : real !== null ? Math.min(1, Math.max(0, 1 - real / CURVE_TOKENS)) : vtr !== null ? Math.min(1, Math.max(0, (VIRTUAL_START - vtr) / CURVE_TOKENS)) : null;
      out.source = 'pump';
    }
  }
  if (geckoRes?.ok) {
    const a = (await geckoRes.json().catch(() => null) as { data?: { attributes?: Record<string, unknown> } } | null)?.data?.attributes;
    if (a) {
      out.volume24hUsd = num((a.volume_usd as { h24?: unknown } | undefined)?.h24);
      if (out.priceUsd === null) out.priceUsd = num(a.price_usd);
      if (out.marketCapUsd === null) out.marketCapUsd = num(a.market_cap_usd) ?? num(a.fdv_usd);
      if (out.source === 'none') out.source = 'gecko';
    }
  }
  out.updatedAt = Date.now(); await store.set('cache', `market:${mint}`, out).catch(() => undefined);
  return out;
}
/** 5-minute candles from GeckoTerminal for the coin's most liquid pool. Empty until the coin is indexed. */
export async function candles(cfg: Config, store: Store, mint: string): Promise<Candle[]> {
  if (cfg.mock || !isAddress(mint)) return [];
  const cached = await store.get<{ at: number; rows: Candle[] }>('cache', `ohlcv:${mint}`); if (cached && Date.now() - cached.at < 30_000) return cached.rows;
  let rows: Candle[] = [];
  const pools = await tryFetch(`https://api.geckoterminal.com/api/v2/networks/solana/tokens/${mint}/pools?page=1`, { timeout: 8_000 });
  const pool = pools?.ok ? (await pools.json().catch(() => null) as { data?: { attributes?: { address?: string } }[] } | null)?.data?.[0]?.attributes?.address : null;
  if (isAddress(pool)) {
    const res = await tryFetch(`https://api.geckoterminal.com/api/v2/networks/solana/pools/${pool}/ohlcv/minute?aggregate=5&limit=288&currency=usd`, { timeout: 8_000 });
    const list = res?.ok ? (await res.json().catch(() => null) as { data?: { attributes?: { ohlcv_list?: number[][] } } } | null)?.data?.attributes?.ohlcv_list : null;
    if (Array.isArray(list)) rows = list.filter(r => Array.isArray(r) && r.length >= 6 && r.every(Number.isFinite)).map(r => ({ time: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] })).sort((a, b) => a.time - b.time);
  }
  await store.set('cache', `ohlcv:${mint}`, { at: Date.now(), rows }).catch(() => undefined);
  return rows;
}

/**
 * Board summaries for a page of people. Simulated coins get the preview series. Real coins use what is already cached,
 * and at most six stale ones are refreshed per request so a full board never fans out into dozens of upstream calls.
 */
export async function quotes(cfg: Config, store: Store, docs: { slug: string | null; coin: { mint: string; preview?: boolean } | null }[]): Promise<Record<string, Quote>> {
  const out: Record<string, Quote> = {}; let budget = 6;
  await Promise.all(docs.map(async d => {
    if (!d.slug || !d.coin) return;
    if (d.coin.preview) { if (cfg.mock) out[d.slug] = simQuote(d.coin.mint); return; }
    let m = await store.get<Market>('cache', `market:${d.coin.mint}`);
    if ((!m || Date.now() - m.updatedAt > 120_000) && budget-- > 0) m = await market(cfg, store, d.coin.mint);
    const rows = (await store.get<{ at: number; rows: Candle[] }>('cache', `ohlcv:${d.coin.mint}`))?.rows ?? [];
    out[d.slug] = quoteFrom(rows, m?.marketCapUsd ?? null);
  }));
  return out;
}

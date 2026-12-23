import type { Candle, Market, Quote } from '../shared/types.ts';

/**
 * Preview builds only: a made-up market for a simulated coin, so the board, charts and numbers can be reviewed before
 * anything is on-chain. The series is a pure function of the mint and the clock, so every visitor sees the same shape.
 * It is never used for a real coin, and every screen that shows it says the data is simulated.
 */
const STEP = 300; const DAY_STEPS = 288; const SUPPLY = 1_000_000_000;

function seedOf(text: string): number { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** Deterministic 0..1 noise for an integer position. */
function noise(seed: number, n: number): number { let x = (seed ^ Math.imul(n, 374761393)) >>> 0; x = Math.imul(x ^ (x >>> 13), 1274126177) >>> 0; return ((x ^ (x >>> 16)) >>> 0) / 4294967295; }

function shape(mint: string) {
  const s = seedOf(mint); const r = (n: number) => noise(s, n);
  return { s, base: 10 ** (-4.6 + r(1) * 1.9), a1: 0.1 + r(2) * 0.28, a2: 0.05 + r(3) * 0.12, a3: 0.02 + r(4) * 0.05, p1: r(5) * 6.283, p2: r(6) * 6.283, p3: r(7) * 6.283, t1: 150 + r(8) * 260, t2: 40 + r(9) * 50, t3: 9 + r(10) * 9, drift: (r(11) - 0.42) * 0.0011 };
}
function priceAt(sh: ReturnType<typeof shape>, bucket: number): number {
  const rel = bucket % 100_000;
  const wave = sh.a1 * Math.sin(rel / sh.t1 + sh.p1) + sh.a2 * Math.sin(rel / sh.t2 + sh.p2) + sh.a3 * Math.sin(rel / sh.t3 + sh.p3) + sh.drift * (rel % 2_000);
  return sh.base * Math.exp(wave) * (1 + (noise(sh.s, bucket) - 0.5) * 0.02);
}

/** The price at a moment: the five-minute series, eased between its points, with a small flutter every few seconds. */
function priceNow(sh: ReturnType<typeof shape>, now: number): number {
  const t = now / 1000 / STEP; const b = Math.floor(t); const f = t - b; const a = priceAt(sh, b); const z = priceAt(sh, b + 1);
  return (a + (z - a) * f) * (1 + (noise(sh.s, Math.floor(now / 3000) + 11_000_000) - 0.5) * 0.006);
}
export function simCandles(mint: string, now = Date.now()): Candle[] {
  const sh = shape(mint); const last = Math.floor(now / 1000 / STEP); const out: Candle[] = [];
  for (let b = last - DAY_STEPS + 1; b <= last; b++) {
    const open = priceAt(sh, b); const close = b === last ? priceNow(sh, now) : priceAt(sh, b + 1); const wick = 1 + noise(sh.s, b + 7_000_000) * 0.012;
    out.push({ time: b * STEP, open, close, high: Math.max(open, close) * wick, low: Math.min(open, close) / wick, volume: 40 + noise(sh.s, b + 3_000_000) ** 3 * 2_400 });
  }
  return out;
}
export function simMarket(mint: string, now = Date.now()): Market {
  const rows = simCandles(mint, now); const price = rows[rows.length - 1].close; const cap = price * SUPPLY;
  return { mint, priceUsd: price, marketCapUsd: cap, volume24hUsd: rows.reduce((n, r) => n + r.volume, 0), curve: Math.min(1, cap / 69_000), graduated: cap >= 69_000, holders: 40 + Math.round(noise(seedOf(mint), 99) * 2_600), updatedAt: now, source: 'preview' };
}
/** Board summary from candles: market cap, 24 h change and a 24-point sparkline. */
export function quoteFrom(rows: Candle[], capUsd: number | null): Quote {
  if (rows.length < 2) return { priceUsd: capUsd === null ? null : capUsd / SUPPLY, capUsd, change24h: null, spark: [] };
  const day = rows.filter(r => r.time >= rows[rows.length - 1].time - 86_400); const first = day[0].open; const last = day[day.length - 1].close;
  const spark: number[] = []; for (let i = 0; i < 24; i++) spark.push(day[Math.min(day.length - 1, Math.round(i * (day.length - 1) / 23))].close);
  return { priceUsd: last, capUsd, change24h: first > 0 ? (last - first) / first : null, spark };
}
export const simQuote = (mint: string, now = Date.now()): Quote => { const rows = simCandles(mint, now); return quoteFrom(rows, rows[rows.length - 1].close * SUPPLY); };

/** Where a preview build serves media from: seeded faces and the sample 3D model are static files of the site. */
export const previewUrl = (key: string): string => key.startsWith('seed/') ? `/people/${key.slice(5)}` : key === 'preview/subject.glb' ? '/models/human-v1.glb' : `/media/${key}`;

import type { Store } from './store.ts';
import type { PersonDoc } from './people.ts';
import type { User } from './auth.ts';
import { b58 } from './util.ts';
import { slugify, type Role } from '../shared/types.ts';

/**
 * Preview builds only: invented people, so the board can be reviewed before anyone real has joined. Their photos are
 * AI-made faces of people who do not exist, their coins are simulated, and none of this is ever written to a
 * production store (only the preview backends call seedPreview).
 */
const PEOPLE: { photo: number; name: string; ticker: string; role: Role; bio: string; hoursAgo: number }[] = [
  { photo: 1, name: 'Dario Vance', ticker: 'DARIO', role: 'trader', bio: 'Charts until 4 am. Mostly perps, sometimes sleep.', hoursAgo: 3 },
  { photo: 10, name: 'Mina Seo', ticker: 'MINA', role: 'streamer', bio: 'Ranked grind, live every day.', hoursAgo: 8 },
  { photo: 9, name: 'Marcus Bell', ticker: 'BELL', role: 'creator', bio: 'Two mics, one show, zero scripts.', hoursAgo: 13 },
  { photo: 14, name: 'Zadie Okafor', ticker: 'ZADIE', role: 'creator', bio: 'Fashion, thrifted and filmed.', hoursAgo: 19 },
  { photo: 11, name: 'Walt Greer', ticker: 'WALT', role: 'trader', bio: 'On a trading floor since 1992. Still early.', hoursAgo: 25 },
  { photo: 2, name: 'Juno Avery', ticker: 'JUNO', role: 'streamer', bio: 'Live five nights a week. Cozy games and bad decisions.', hoursAgo: 30 },
  { photo: 15, name: 'Rafa Montiel', ticker: 'RAFA', role: 'trader', bio: 'Macro in the morning, memes at night.', hoursAgo: 37 },
  { photo: 12, name: 'Anika Rao', ticker: 'ANIKA', role: 'athlete', bio: 'Marathons, then pancakes.', hoursAgo: 44 },
  { photo: 13, name: 'Leo Hartmann', ticker: 'LEO', role: 'builder', bio: 'Ships small tools on weekends.', hoursAgo: 52 },
  { photo: 6, name: 'Marta Solis', ticker: 'MARTA', role: 'founder', bio: 'Third company. The first two taught me everything.', hoursAgo: 60 },
  { photo: 5, name: 'Kai Brenner', ticker: 'KAI', role: 'athlete', bio: 'Coach. 5 am lifts, 9 pm regrets.', hoursAgo: 71 },
  { photo: 16, name: 'Freya Lind', ticker: 'FREYA', role: 'builder', bio: 'Designs interfaces, breaks them, fixes them.', hoursAgo: 80 },
  { photo: 3, name: 'Tomas Reyes', ticker: 'TOMAS', role: 'creator', bio: 'Street photography, one city a month.', hoursAgo: 92 },
  { photo: 8, name: 'Pilar Costa', ticker: 'PILAR', role: 'artist', bio: 'Painter. Large canvases, small studio.', hoursAgo: 101 },
  { photo: 7, name: 'Nico Faro', ticker: 'NICO', role: 'artist', bio: 'Producer. Analog synths, digital rent.', hoursAgo: 115 },
  { photo: 4, name: 'Ines Morel', ticker: 'INES', role: 'founder', bio: 'Building a notes app that forgets on purpose.', hoursAgo: 130 },
];
const pad = (n: number): string => String(n).padStart(2, '0');
const fill = (n: number, salt: number): Uint8Array => { const out = new Uint8Array(32); for (let i = 0; i < 32; i++) out[i] = (n * 37 + salt * 101 + i * 13 + ((i * i * (n + salt)) % 251)) & 255; return out; };

/** Fills an empty preview store. Photos are static files of the site (people/01.jpg ...). */
export async function seedPreview(store: Store): Promise<void> {
  if (await store.get('kv', 'preview-seed')) return;
  const now = Date.now(); const list = PEOPLE;
  for (const [i, s] of list.entries()) {
    const n = i + 1; const id = `00000000-0000-4000-8000-0000000000${pad(n)}`; const at = now - s.hoursAgo * 3_600_000;
    const user: User = { id, wallet: b58(fill(n, 1)), x: null, createdAt: at };
    await store.set('users', id, user, { u1: user.wallet, u2: null, n1: at });
    const p: PersonDoc = {
      id, state: 'live', relationship: 'self', slug: slugify(s.name), number: list.length - i, displayName: s.name, ticker: s.ticker, bio: s.bio, role: s.role,
      consent: { adult: true, self: true, likeness: true, at }, photos: {}, media: { portrait: { key: `seed/${pad(s.photo)}.jpg`, at, contentType: 'image/jpeg' } }, coinImage: 'portrait', model: null,
      fee: { mode: 'self', launcherBps: 0 }, launcher: null, pending: null,
      coin: { mint: b58(fill(n, 2)), name: s.name, symbol: s.ticker, state: 'live', signature: null, createdAt: at, fees: 'creator', sharing: null, sharingSignature: null, preview: true },
      hiddenReason: null, createdAt: at, updatedAt: at, publishedAt: at,
    };
    await store.set('people', id, p, { u1: `s:${p.slug}`, u2: `t:${p.ticker}`, k1: 'live', n1: at });
  }
  await store.set('kv', 'preview-seed', { at: now, people: list.length });
}

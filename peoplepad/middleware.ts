// Vercel Routing Middleware. The app is a single-page app, so link unfurlers (X, Discord, iMessage) only ever see the
// static index.html. This rewrites its preview tags: absolute image URLs everywhere, and on /p/<slug> the person's own
// name, ticker and picture. Lives next to vercel.json because peoplepad/ is the Vercel project root.

export const config = { matcher: ['/', '/tokenize', '/people', '/invite', '/docs', '/p/:slug'] };

const attr = (value: string): string => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

interface Card { title: string; description: string; image: string }

async function personCard(origin: string, slug: string): Promise<Card | null> {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  try {
    const res = await fetch(`${origin}/api/people/${slug}`, { signal: AbortSignal.timeout(2500) }); if (!res.ok) return null;
    const { person } = await res.json() as { person?: { displayName?: string; ticker?: string; bio?: string; coinImage?: string; media?: Record<string, { url?: string } | undefined> } };
    if (!person?.displayName || !person.ticker) return null;
    const picture = person.media?.[person.coinImage ?? 'portrait']?.url;
    return {
      title: `${person.displayName} ($${person.ticker}) · PeoplePad`,
      description: (person.bio || `${person.displayName} tokenized themself on PeoplePad.`).slice(0, 200),
      image: picture ? (picture.startsWith('http') ? picture : `${origin}${picture}`) : `${origin}/og.jpg`,
    };
  } catch { return null; }
}

export default async function middleware(request: Request): Promise<Response | undefined> {
  // Subrequests made below carry this header and pass straight through, so the middleware never re-enters itself.
  if (request.headers.get('x-peoplepad-og') || request.method !== 'GET') return undefined;
  const url = new URL(request.url);
  const page = await fetch(request, { redirect: 'manual', headers: { 'x-peoplepad-og': '1' } });
  if (page.status !== 200 || !(page.headers.get('content-type') ?? '').includes('text/html')) return undefined;

  const match = /^\/p\/([^/]+)$/.exec(url.pathname);
  const card = match ? await personCard(url.origin, match[1]) : null;
  let html = (await page.text()).replace(/(<meta (?:property="og:image"|name="twitter:image") content=")\/og\.jpg(")/g, `$1${attr(card?.image ?? `${url.origin}/og.jpg`)}$2`);
  if (card) {
    html = html
      .replace(/<title>.*?<\/title>/s, `<title>${attr(card.title)}</title>`)
      .replace(/(<meta (?:property="og:title"|name="twitter:title") content=")[^"]*(")/g, `$1${attr(card.title)}$2`)
      .replace(/(<meta (?:property="og:description"|name="twitter:description"|name="description") content=")[^"]*(")/g, `$1${attr(card.description)}$2`);
  }
  const headers = new Headers(page.headers);
  // The body was decompressed for rewriting, so the old length and encoding no longer describe it.
  headers.delete('content-encoding'); headers.set('content-length', String(new TextEncoder().encode(html).length));
  return new Response(html, { status: 200, headers });
}

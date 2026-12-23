// Saves the public X picture of every featured call-out handle (VITE_PP_CALLOUTS or PP_CALLOUTS, a comma list) into
// public/callouts/<handle>.jpg before the site is built, so the front page does not depend on a third party at view
// time. Best effort: a handle whose picture cannot be fetched is skipped and the tile falls back at view time.
import { mkdir, writeFile } from 'node:fs/promises';

const handles = [...new Set((process.env.VITE_PP_CALLOUTS ?? process.env.PP_CALLOUTS ?? '').split(',').map(h => h.trim().replace(/^@/, '')).filter(h => /^[A-Za-z0-9_]{1,15}$/.test(h)))].slice(0, 40);
if (handles.length === 0) process.exit(0);
await mkdir(new URL('../public/callouts/', import.meta.url), { recursive: true });
const sources = h => [`https://unavatar.io/x/${h}?fallback=false`, `https://unavatar.io/twitter/${h}?fallback=false`];
let saved = 0;
for (const handle of handles) {
  for (const url of sources(handle)) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: 'follow' });
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) continue;
      const bytes = Buffer.from(await r.arrayBuffer()); if (bytes.length < 800 || bytes.length > 2_000_000) continue;
      await writeFile(new URL(`../public/callouts/${handle.toLowerCase()}.jpg`, import.meta.url), bytes); saved++; break;
    } catch { /* try the next source */ }
  }
}
console.log(`call-out pictures: ${saved} of ${handles.length} saved`);

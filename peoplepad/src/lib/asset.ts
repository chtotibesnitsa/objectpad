import { useEffect, useState } from 'react';

/** True when this build carries its own backend in the browser (a shareable preview with no server). */
export const LOCAL = import.meta.env.VITE_PP_LOCAL === '1';
/** True when this build runs inside an embedded frame, where the address bar cannot be used for routing. */
export const FRAMED = import.meta.env.VITE_PP_FRAME === '1';

/** URL of a file shipped with the site (public/). Site-absolute paths from the API pass through the same way. */
export const asset = (path: string): string => (/^(https?:|blob:|data:)/.test(path) ? path : `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`);

/** An image source that may need the preview backend to produce it (the owner's private photos). */
export function useSrc(url: string | null | undefined, token: string | null = null): string | null {
  const direct = !LOCAL || !url || !url.startsWith('/api/');
  const [src, setSrc] = useState<string | null>(direct ? url ?? null : null);
  useEffect(() => {
    if (direct) { setSrc(url ?? null); return; }
    let alive = true; let made: string | null = null;
    void import('./local').then(m => m.objectUrl(url!, token)).then(u => { made = u; if (alive) setSrc(u); else if (u) URL.revokeObjectURL(u); }).catch(() => undefined);
    return () => { alive = false; if (made) URL.revokeObjectURL(made); };
  }, [url, direct, token]);
  return src;
}

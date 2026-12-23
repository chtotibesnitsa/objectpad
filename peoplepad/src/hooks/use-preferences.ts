import { useEffect, useState } from 'react';

/** Motion preference of the device. Decorative 3D and loops stop when the person asks for reduced motion. */
export function usePreferences(): { reducedMotion: boolean } {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => { const q = window.matchMedia('(prefers-reduced-motion: reduce)'); const changed = () => setReducedMotion(q.matches); q.addEventListener('change', changed); return () => q.removeEventListener('change', changed); }, []);
  return { reducedMotion };
}

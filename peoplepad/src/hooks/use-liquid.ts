import { useEffect, type RefObject } from 'react';
import { IS_TOUCH } from '@/lib/perf';

/**
 * Moves a liquid-glass surface's specular highlight with the pointer, and optionally tilts it a few degrees.
 * Writes CSS variables on the element inside one animation frame, so it never triggers a React render.
 */
export function useLiquid(ref: RefObject<HTMLElement | null>, tilt = 0): void {
  useEffect(() => {
    const el = ref.current; if (!el || IS_TOUCH || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0; let x = 0.3; let y = 0;
    const apply = () => { frame = 0; el.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`); el.style.setProperty('--my', `${(y * 100).toFixed(1)}%`); if (tilt) el.style.transform = `perspective(1400px) rotateX(${((0.5 - y) * tilt).toFixed(2)}deg) rotateY(${((x - 0.5) * tilt).toFixed(2)}deg)`; };
    const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)); if (!frame) frame = requestAnimationFrame(apply); };
    const leave = () => { x = 0.3; y = 0; if (tilt) el.style.transform = ''; if (!frame) frame = requestAnimationFrame(apply); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerleave', leave);
    return () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); cancelAnimationFrame(frame); };
  }, [ref, tilt]);
}

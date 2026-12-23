import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A number that shows it moved: when the value changes it flashes green or red and settles back. The flash is a CSS
 * animation restarted by a key, so a board of sixty of these costs nothing while prices are still.
 */
export function Tick({ value, children, className }: { value: number | null | undefined; children: ReactNode; className?: string }) {
  const last = useRef<number | null | undefined>(value); const [flash, setFlash] = useState<{ dir: 'up' | 'down'; n: number } | null>(null);
  useEffect(() => {
    const before = last.current; last.current = value;
    if (before === null || before === undefined || value === null || value === undefined || before === value) return;
    setFlash(f => ({ dir: value > before ? 'up' : 'down', n: (f?.n ?? 0) + 1 }));
  }, [value]);
  return <span key={flash?.n ?? 0} className={cn('tnum inline-block', flash && (flash.dir === 'up' ? 'tick-up' : 'tick-down'), className)}>{children}</span>;
}

/** The last day's price as a filled line with a live point at the end. Plain SVG, sized by its container. */
export function LiveSpark({ points, up, className, tone }: { points: number[]; up: boolean; className?: string; tone?: 'light' | 'dark' }) {
  const id = useId(); if (points.length < 2) return null;
  const min = Math.min(...points); const span = Math.max(...points) - min || 1; const n = points.length - 1;
  const xy = points.map((v, i) => [i / n * 100, 30 - (v - min) / span * 26] as const);
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
  const color = up ? (tone === 'dark' ? '#3DDC97' : '#0A9D5C') : (tone === 'dark' ? '#FF6B6E' : '#E5383B'); const [ex, ey] = xy[n];
  return (
    <div className={cn('relative', className)} aria-hidden>
      <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".38" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
        <path d={`${line}L100 34L0 34Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <i className="live-dot absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${ex}%`, top: `${ey / 34 * 100}%`, background: color }} />
    </div>
  );
}

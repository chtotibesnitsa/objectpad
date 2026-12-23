import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { roleLabel, type PublicPerson, type Quote } from '@shared/types';
import { asset } from '@/lib/asset';
import { usd } from '@/lib/format';
import { cn } from '@/lib/utils';

export const photoOf = (p: PublicPerson): string | null => { const m = p.media[p.coinImage] ?? p.media.portrait ?? p.media.cartoon ?? p.media.body; return m ? asset(m.url) : null; };
export const signed = (v: number): string => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(Math.abs(v) >= 1 ? 0 : 1)}%`;

/** 24 hour change, green or red. Renders nothing until there is market data. */
export function Change({ value, className }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return <span className={cn('tnum font-bold', value >= 0 ? 'text-up' : 'text-down', className)}>{signed(value)}</span>;
}

/** A tiny line of the last day's price. Plain SVG, so a board of sixty costs nothing to draw. */
export function Spark({ points, up, className }: { points: number[]; up: boolean; className?: string }) {
  if (points.length < 2) return null;
  const min = Math.min(...points); const span = Math.max(...points) - min || 1;
  const d = points.map((v, i) => `${i ? 'L' : 'M'}${(i / (points.length - 1) * 100).toFixed(1)} ${(27 - (v - min) / span * 24).toFixed(1)}`).join('');
  return <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden className={cn('h-7 w-16', className)}><path d={d} fill="none" stroke={up ? '#0A9D5C' : '#E5383B'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" /></svg>;
}

/** One person on the board: their face first, then name, ticker and how the coin is doing. */
export function PersonCard({ person, quote, eager }: { person: PublicPerson; quote?: Quote; eager?: boolean }) {
  const photo = photoOf(person); const role = roleLabel(person.role); const up = (quote?.change24h ?? 0) >= 0;
  return (
    <Link to={`/p/${person.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[20px] bg-mist">
        {photo && <img src={photo} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]" />}
        {role && <span className="on-photo absolute left-2.5 top-2.5">{role}</span>}
        {quote?.change24h !== null && quote?.change24h !== undefined && <span className={cn('on-photo absolute right-2.5 top-2.5', up ? '!text-up' : '!text-down')}>{signed(quote.change24h)}</span>}
      </div>
      <div className="mt-3 flex items-start justify-between gap-2 px-0.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-[16px] font-bold leading-tight tracking-[-0.01em]"><span className="truncate">{person.displayName}</span>{person.x && <BadgeCheck className="size-4 shrink-0 fill-verify text-white" aria-label="Signed in with X" />}</p>
          <p className="tnum mt-0.5 truncate text-[14px] font-semibold text-ink/65">${person.ticker}{quote?.capUsd !== null && quote?.capUsd !== undefined && <> · {usd(quote.capUsd)}</>}</p>
        </div>
        {quote && <Spark points={quote.spark} up={up} className="mt-1 shrink-0" />}
      </div>
    </Link>
  );
}

/** Placeholder with the card's exact footprint, shown while the board loads. */
export const PersonCardSkeleton = () => <div aria-hidden><div className="skeleton aspect-[4/5] rounded-[20px]" /><div className="skeleton mt-3 h-4 w-2/3 rounded-full" /><div className="skeleton mt-2 h-3.5 w-1/3 rounded-full" /></div>;

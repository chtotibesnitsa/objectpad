import { Link } from 'react-router-dom';
import { BadgeCheck } from 'lucide-react';
import { roleLabel, type PublicPerson, type Quote } from '@shared/types';
import { asset } from '@/lib/asset';
import { usd } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LiveSpark, Tick } from './Live';

export const photoOf = (p: PublicPerson): string | null => { const m = p.media[p.coinImage] ?? p.media.portrait ?? p.media.cartoon ?? p.media.body; return m ? asset(m.url) : null; };
export const signed = (v: number): string => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(Math.abs(v) >= 1 ? 0 : 1)}%`;

/** 24 hour change, green or red. Renders nothing until there is market data. */
export function Change({ value, className, tone }: { value: number | null | undefined; className?: string; tone?: 'dark' }) {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return <span className={cn('tnum font-bold', value >= 0 ? (tone ? 'text-[#3DDC97]' : 'text-up') : (tone ? 'text-[#FF7A7D]' : 'text-down'), className)}>{signed(value)}</span>;
}

/**
 * One person on the board. The photo is the card; their market sits on it in a pane of glass: name, ticker, a price
 * that ticks, the day's chart and the change. Nothing is shown in the pane until the coin has real market data.
 */
export function PersonCard({ person, quote, eager }: { person: PublicPerson; quote?: Quote; eager?: boolean }) {
  const photo = photoOf(person); const role = roleLabel(person.role); const up = (quote?.change24h ?? 0) >= 0; const has = !!quote && quote.spark.length > 1;
  return (
    <Link to={`/p/${person.slug}`} className="group relative block overflow-hidden rounded-[24px] bg-mist shadow-card transition-[transform,box-shadow] duration-300 ease-out hover:-translate-y-1 hover:shadow-pop">
      <div className="relative aspect-[4/5.4]">
        {photo && <img src={photo} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]" />}
        {role && <span className="lg-dark absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold">{role}</span>}
        <div className="lg-dark sheen absolute inset-x-2 bottom-2 rounded-[18px] p-3 sm:inset-x-2.5 sm:bottom-2.5 sm:p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1 text-[15px] font-bold leading-tight tracking-[-0.01em] sm:text-[16px]"><span className="truncate">{person.displayName}</span>{person.x && <BadgeCheck className="size-4 shrink-0 fill-verify text-white" aria-label="Signed in with X" />}</p>
            <Tick value={quote?.change24h} className="shrink-0 text-[13px] sm:text-[14px]"><Change value={quote?.change24h} tone="dark" /></Tick>
          </div>
          <p className="tnum mt-0.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-white/80 sm:text-[13px]">
            <span className="truncate">${person.ticker}{quote?.capUsd !== null && quote?.capUsd !== undefined && <> · {usd(quote.capUsd)}</>}</span>
            {quote?.priceUsd !== null && quote?.priceUsd !== undefined && <Tick value={quote.priceUsd} className="hidden shrink-0 text-white sm:inline-block">{usd(quote.priceUsd, false)}</Tick>}
          </p>
          {has && <LiveSpark points={quote.spark} up={up} tone="dark" className="mt-2 h-8 w-full sm:h-9" />}
        </div>
      </div>
    </Link>
  );
}

/** Placeholder with the card's exact footprint, shown while the board loads. */
export const PersonCardSkeleton = () => <div aria-hidden className="skeleton aspect-[4/5.4] rounded-[24px]" />;

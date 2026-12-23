import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { GENESIS_SLOTS, ROLES, type Role } from '@shared/types';
import { usePeople } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { pad3 } from '@/lib/format';
import { cn } from '@/lib/utils';
import { PersonCard, PersonCardSkeleton } from './PersonCard';
import { Seg } from './ui';

type Sort = 'trending' | 'new' | 'top';
const GRID = 'grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

/** The first seats, shown while nobody is live yet. Number 001 is the call to action. */
function OpenSeats({ count }: { count: number }) {
  return (
    <ul className={GRID}>
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <Link to="/tokenize" className={cn('press flex aspect-[4/5] flex-col justify-between rounded-[20px] p-4', i === 0 ? 'bg-ink text-white' : 'border border-dashed border-ink/25 text-ink hover:border-ink')}>
            <span className="tnum text-[13px] font-bold opacity-70">Genesis</span>
            <span><span className="tnum display block text-[44px]">#{pad3(i + 1)}</span><span className="mt-1.5 flex items-center gap-1 text-[14px] font-semibold">{i === 0 ? <>Claim it<ArrowRight className="size-4" /></> : 'Open'}</span></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * The board: everyone who is live, faces first. `limit` caps the rows shown (the home page shows a teaser);
 * `search` adds the name and ticker filter used on the People page.
 */
export function Board({ limit, search, className }: { limit?: number; search?: boolean; className?: string }) {
  const board = usePeople(60); const { status } = useSession();
  const [sort, setSort] = useState<Sort>('trending'); const [role, setRole] = useState<Role | 'all'>('all'); const [query, setQuery] = useState<string>('');
  const people = board.data?.people ?? []; const quotes = board.data?.quotes ?? {};
  const roles = useMemo(() => ROLES.filter(r => people.some(p => p.role === r.id)), [people]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\$/, '');
    const list = people.filter(p => (role === 'all' || p.role === role) && (!q || p.displayName.toLowerCase().includes(q) || p.ticker.toLowerCase().includes(q)));
    const by = (pick: (slug: string) => number) => [...list].sort((a, b) => pick(b.slug) - pick(a.slug));
    const sorted = sort === 'new' ? [...list].sort((a, b) => b.publishedAt - a.publishedAt) : sort === 'top' ? by(s => quotes[s]?.capUsd ?? -1) : by(s => quotes[s]?.change24h ?? -9);
    return limit ? sorted.slice(0, limit) : sorted;
  }, [people, quotes, role, sort, query, limit]);
  const pill = (active: boolean) => cn('press shrink-0 rounded-full px-3.5 py-2 text-[14px] font-semibold transition-colors', active ? 'bg-ink text-white' : 'bg-mist text-ink hover:bg-fog');

  if (!board.isLoading && people.length === 0) return <div className={className}><OpenSeats count={limit ?? 10} /></div>;
  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <Seg label="Sort the board" value={sort} onChange={setSort} options={[{ id: 'trending', label: 'Trending' }, { id: 'new', label: 'New' }, { id: 'top', label: 'Top' }]} />
        {roles.length > 1 && (
          <div className="no-scrollbar -mx-4 flex min-w-0 flex-1 gap-1.5 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="group" aria-label="Filter by what people do">
            <button type="button" aria-pressed={role === 'all'} onClick={() => setRole('all')} className={pill(role === 'all')}>Everyone</button>
            {roles.map(r => <button key={r.id} type="button" aria-pressed={role === r.id} onClick={() => setRole(r.id)} className={pill(role === r.id)}>{r.plural}</button>)}
          </div>
        )}
        {search && (
          <label className="relative w-full sm:ml-auto sm:w-64">
            <span className="sr-only">Search people</span><Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink/55" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Name or $ticker" className="w-full !rounded-full !py-2 !pl-10 !text-[15px]" />
          </label>
        )}
      </div>
      {status?.preview && <p className="mt-3 text-[13.5px] font-medium text-ink/65">Preview data. These people are invented and their markets are simulated. Real pages appear when real people launch.</p>}
      <ul className={cn(GRID, 'mt-6')}>
        {board.isLoading ? Array.from({ length: limit ?? 10 }, (_, i) => <li key={i}><PersonCardSkeleton /></li>)
          : shown.map((p, i) => <li key={p.slug}><PersonCard person={p} quote={quotes[p.slug]} eager={i < 5} /></li>)}
      </ul>
      {!board.isLoading && shown.length === 0 && <p className="mt-10 text-center text-[16px] font-semibold text-ink/65">Nobody matches that yet.</p>}
      {status && people.length > 0 && people.length < GENESIS_SLOTS && !limit && !status.preview && <p className="mt-8 text-[14px] font-semibold text-ink/65">Genesis #{pad3(people.length + 1)} is the next open number.</p>}
    </div>
  );
}

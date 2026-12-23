import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Box, ExternalLink, Flag, Share2 } from 'lucide-react';
import { usePerson, useCandles, usePeople } from '@/lib/queries';
import { asset } from '@/lib/asset';
import { Change, PersonCard } from '@/components/PersonCard';
import { useSession } from '@/lib/session';
import { api, errorText } from '@/lib/api';
import { ago, pad3, shortAddress, usd, xIntent } from '@/lib/format';
import { GENESIS_SLOTS, MEDIA_KINDS, MEDIA_LABEL, pct, roleLabel, type Market, type MediaKind, type PublicPerson } from '@shared/types';
import { TradePanel } from '@/components/TradePanel';
import { XLogo } from '@/components/ConnectDialog';
import { CopyChip, Dialog, ErrorNote, Spinner, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';

const Viewer = lazy(() => import('@/three/Viewer'));
const Chart = lazy(() => import('@/components/Chart'));
type Tab = '3d' | MediaKind;

function Stage({ person }: { person: PublicPerson }) {
  const tabs = useMemo<Tab[]>(() => [...MEDIA_KINDS.filter(k => person.media[k]), ...(person.modelUrl ? ['3d' as const] : [])], [person]);
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'portrait');
  useEffect(() => { if (!tabs.includes(tab) && tabs[0]) setTab(tabs[0]); }, [tabs, tab]);
  const role = roleLabel(person.role);
  return (
    <div>
      <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-mist">
        {tab === '3d' && person.modelUrl ? <Suspense fallback={<div className="skeleton absolute inset-0" />}><Viewer src={asset(person.modelUrl)} className="absolute inset-0" label={person.modelUrl.includes('human-v1') ? 'Sample model' : `${person.displayName} in 3D`} /></Suspense>
          : tab !== '3d' && person.media[tab] ? <img key={tab} src={asset(person.media[tab]!.url)} alt={`${person.displayName}, ${MEDIA_LABEL[tab].title.toLowerCase()}`} className="page-enter absolute inset-0 size-full object-cover" />
          : <div className="absolute inset-0 flex items-center justify-center text-[14px] font-semibold text-ink/65">No picture yet</div>}
        {role && <span className="on-photo absolute left-3 top-3">{role}</span>}
        {person.number <= GENESIS_SLOTS && <span className="on-photo absolute right-3 top-3">Genesis #{pad3(person.number)}</span>}
      </div>
      {tabs.length > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto">
          {tabs.map(t => (
            <button key={t} type="button" onClick={() => setTab(t)} aria-pressed={tab === t} aria-label={t === '3d' ? '3D model' : MEDIA_LABEL[t].title}
              className={cn('press relative size-16 shrink-0 overflow-hidden rounded-[14px] bg-mist ring-offset-2 ring-offset-white', tab === t ? 'ring-2 ring-ink' : 'opacity-75 hover:opacity-100')}>
              {t === '3d' ? <span className="flex size-full flex-col items-center justify-center gap-0.5 text-[11px] font-bold"><Box className="size-4" />3D</span> : <img src={asset(person.media[t]!.url)} alt="" className="size-full object-cover" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Stats({ market, change }: { market: Market | null; change: number | null }) {
  const cells = [
    { label: 'Market cap', value: usd(market?.marketCapUsd ?? null) },
    { label: '24h volume', value: usd(market?.volume24hUsd ?? null) },
    { label: 'Holders', value: market?.holders !== null && market?.holders !== undefined ? market.holders.toLocaleString('en-US') : '—' },
  ];
  return (
    <div>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="tnum text-[34px] font-bold leading-none tracking-[-0.03em] sm:text-[40px]">{usd(market?.priceUsd ?? null, false)}</span>
        <Change value={change} className="text-[17px]" />
        {change !== null && <span className="text-[14px] font-semibold text-ink/65">past 24 hours</span>}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4">
        {cells.map(c => <div key={c.label}><dt className="text-[13px] font-semibold text-ink/65">{c.label}</dt><dd className="tnum mt-1 text-[18px] font-bold tracking-[-0.01em]">{c.value}</dd></div>)}
      </dl>
      {market?.curve !== null && market?.curve !== undefined && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[13px] font-semibold"><span className="text-ink/75">{market.graduated ? 'Graduated from the bonding curve' : 'Bonding curve'}</span><span className="tnum font-bold">{Math.round(market.curve * 100)}%</span></div>
          <div className="track mt-2"><span style={{ width: `${Math.max(2, market.curve * 100)}%` }} /></div>
        </div>
      )}
    </div>
  );
}

function FeeCard({ person }: { person: PublicPerson }) {
  const coin = person.coin!;
  const rows = coin.fees === 'cashback' ? [{ who: 'Traders (cashback)', bps: 10_000 }] : coin.sharing ? coin.sharing.map(s => ({ who: s.address === person.wallet ? person.displayName : shortAddress(s.address, 5), bps: s.bps })) : [{ who: person.displayName, bps: 10_000 }];
  return (
    <div className="card rounded-[20px] p-5">
      <p className="text-[15px] font-bold">Where the creator fees go</p>
      <ul className="mt-3 grid gap-2">
        {rows.map(r => <li key={r.who} className="flex items-center justify-between gap-4 text-[15px] font-semibold"><span className="truncate">{r.who}</span><span className="tnum font-bold">{pct(r.bps)}</span></li>)}
      </ul>
      <p className="mt-3 text-[13.5px] font-medium leading-relaxed text-ink/70">{coin.fees === 'cashback' ? 'Set at launch on pump.fun.' : coin.sharing ? 'Written into pump.fun fee sharing by the creator wallet.' : 'pump.fun pays the wallet that created this coin.'}</p>
    </div>
  );
}

function Others({ slug }: { slug: string }) {
  const board = usePeople(60, !!useSession().status?.preview); const list = (board.data?.people ?? []).filter(p => p.slug !== slug).slice(0, 5);
  if (list.length < 2) return null;
  return (
    <section className="mt-16 border-t border-line pt-10 sm:mt-20">
      <div className="flex items-end justify-between gap-4"><h2 className="display text-[26px] sm:text-[32px]">More people</h2><Link to="/people" className="flex items-center gap-1.5 text-[15px] font-bold">See everyone<ArrowRight className="size-4" /></Link></div>
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">{list.map(p => <PersonCard key={p.slug} person={p} quote={board.data?.quotes[p.slug]} />)}</div>
    </section>
  );
}

function Report({ slug }: { slug: string }) {
  const [open, setOpen] = useState<boolean>(false); const [reason, setReason] = useState<string>(''); const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null); const toast = useToast();
  const send = async () => { setBusy(true); setError(null); try { await api(`/people/${slug}/report`, { body: { reason }, auth: false }); setOpen(false); setReason(''); toast('Report sent. Thank you.'); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 text-[14px] font-semibold text-ink/65 hover:text-ink"><Flag className="size-3.5" />Report this page</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Report this page">
        <p className="-mt-2 mb-4 text-[15px] font-medium leading-relaxed text-ink/75">Is this not the real person, or is something here not okay? Tell us what is wrong. Reports are reviewed by a human.</p>
        <textarea value={reason} onChange={e => setReason(e.target.value)} rows={4} maxLength={1000} placeholder="What is wrong with this page?" aria-label="What is wrong" className="w-full" />
        <ErrorNote className="mt-3">{error}</ErrorNote>
        <button type="button" onClick={() => void send()} disabled={busy || reason.trim().length < 10} className="press btn mt-4 min-h-12 w-full text-[15px]">{busy && <Spinner />}Send report</button>
      </Dialog>
    </>
  );
}

export default function Person() {
  const { slug } = useParams(); const query = usePerson(slug); const { me } = useSession();
  const person = query.data?.person; const market = query.data?.market ?? null; const coin = person?.coin ?? null;
  const simulated = market?.source === 'preview';
  const candles = useCandles(slug, !!coin && (!coin.preview || simulated));
  const change = useMemo(() => { const rows = candles.data; if (!rows || rows.length < 2 || rows[0].open <= 0) return null; return (rows[rows.length - 1].close - rows[0].open) / rows[0].open; }, [candles.data]);
  useEffect(() => { if (person) document.title = `${person.displayName} ($${person.ticker}) · PeoplePad`; return () => { document.title = 'PeoplePad · Put yourself on the market'; }; }, [person]);
  useEffect(() => { window.scrollTo(0, 0); }, [slug]);

  if (query.isLoading) return <div className="page flex min-h-[60vh] items-center justify-center"><span role="status" className="flex items-center gap-2.5 text-[15px] font-semibold text-ink/75"><Spinner />Loading</span></div>;
  if (!person) return (
    <div className="page flex min-h-[60vh] flex-col items-center justify-center text-center">
      <h1 className="display text-[40px]">No one by that name.</h1>
      <p className="mt-3 max-w-md text-[16px] font-medium text-ink/75">This page does not exist, or the person took it down.</p>
      <Link to="/people" className="press cta-hero mt-7 min-h-12 px-6 text-[15px]">See who is live<ArrowRight className="size-4" /></Link>
    </div>
  );
  const mine = me?.person?.slug === person.slug; const url = `${window.location.origin}/p/${person.slug}`;
  return (
    <div className="page pb-10 pt-6 sm:pt-10">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-12 xl:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-[440px] lg:sticky lg:top-24"><Stage person={person} /></div>
        <div className="grid min-w-0 gap-6">
          <div>
            <p className="text-[14px] font-semibold text-ink/65">{person.relationship === 'invited' ? 'Invited, then agreed' : 'Tokenized themself'} · {ago(person.publishedAt)}</p>
            <h1 className="display mt-2 flex flex-wrap items-center gap-x-3 break-words text-[40px] leading-[1.02] sm:text-[56px]">{person.displayName}{person.x && <BadgeCheck className="size-8 shrink-0 fill-verify text-white sm:size-10" aria-label="Signed in with X" />}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="chip-dark">${person.ticker}</span>
              {person.x && <a href={`https://x.com/${person.x.handle}`} target="_blank" rel="noreferrer" className="press chip"><XLogo className="size-3" />@{person.x.handle}</a>}
              {coin && <CopyChip value={coin.mint} label="Contract address">CA {shortAddress(coin.mint, 5)}</CopyChip>}
              {coin && !coin.preview && coin.signature && <a href={`https://solscan.io/tx/${coin.signature}`} target="_blank" rel="noreferrer" className="press chip">Launch tx<ExternalLink className="size-3.5" /></a>}
            </div>
            {person.bio && <p className="mt-4 max-w-2xl text-[17px] font-medium leading-relaxed text-ink/80">{person.bio}</p>}
          </div>
          {coin && <Stats market={market} change={change} />}
          {coin && (
            <div className="card overflow-hidden rounded-[20px] p-2">
              <div className="flex items-center justify-between gap-3 px-3 pb-1 pt-2">
                <p className="text-[14px] font-bold">Price, 5 minute candles</p>
                {simulated ? <span className="text-[13px] font-semibold text-ink/65">Simulated in this preview</span>
                  : !coin.preview ? <a href={`https://pump.fun/coin/${coin.mint}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[13px] font-bold hover:underline">Open on pump.fun<ExternalLink className="size-3.5" /></a> : null}
              </div>
              {candles.data && candles.data.length > 1 ? <Suspense fallback={<div className="h-[260px] sm:h-[320px]" />}><Chart candles={candles.data} className="h-[260px] sm:h-[320px]" /></Suspense>
                : <div className="m-1 flex h-[200px] items-center justify-center rounded-[14px] bg-mist text-center text-[14px] font-semibold text-ink/65">{candles.isLoading ? 'Loading the chart' : coin.preview ? 'A preview coin has no chart' : 'No trades charted yet'}</div>}
            </div>
          )}
          {coin && <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,.85fr)]"><TradePanel coin={coin} /><FeeCard person={person} /></div>}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <a href={xIntent(mine ? `I put myself on the market. $${person.ticker} on PeoplePad` : `${person.displayName} is on the market. $${person.ticker} on PeoplePad`, url)} target="_blank" rel="noreferrer" className="press btn min-h-11 px-5 text-[14px]"><Share2 className="size-4" />Share</a>
              {mine && <Link to="/tokenize" className="press btn min-h-11 px-5 text-[14px]">Manage my profile</Link>}
            </div>
            <Report slug={person.slug} />
          </div>
        </div>
      </div>
      <Others slug={person.slug} />
    </div>
  );
}

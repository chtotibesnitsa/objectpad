import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Box, ExternalLink, Flag, Share2 } from 'lucide-react';
import { usePerson, useCandles } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { api, errorText } from '@/lib/api';
import { ago, pad3, shortAddress, usd, xIntent } from '@/lib/format';
import { GENESIS_SLOTS, MEDIA_KINDS, MEDIA_LABEL, pct, type CoinView, type Market, type MediaKind, type PublicPerson } from '@shared/types';
import { TradePanel } from '@/components/TradePanel';
import { XLogo } from '@/components/ConnectDialog';
import { CopyChip, Dialog, ErrorNote, Liquid, Seg, Spinner, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';

const Viewer = lazy(() => import('@/three/Viewer'));
const Chart = lazy(() => import('@/components/Chart'));
type Tab = '3d' | MediaKind;

function Stage({ person }: { person: PublicPerson }) {
  const tabs = useMemo<Tab[]>(() => [...(person.modelUrl ? ['3d' as const] : []), ...MEDIA_KINDS.filter(k => person.media[k])], [person]);
  const [tab, setTab] = useState<Tab>(tabs[0] ?? 'portrait');
  useEffect(() => { if (!tabs.includes(tab) && tabs[0]) setTab(tabs[0]); }, [tabs, tab]);
  return (
    <Liquid className="rounded-[40px] p-2.5">
      <div className="mirror crop relative aspect-[4/5] overflow-hidden rounded-[31px] sm:aspect-square lg:aspect-[4/5]">
        <i /><i /><i /><i />
        {tab === '3d' && person.modelUrl ? <Suspense fallback={null}><Viewer src={person.modelUrl} className="absolute inset-0" label={person.modelUrl.includes('/preview/') ? 'Sample model · preview' : `${person.displayName} · 3D double`} /></Suspense>
          : tab !== '3d' && person.media[tab] ? <img key={tab} src={person.media[tab]!.url} alt={`${person.displayName}, ${MEDIA_LABEL[tab].title.toLowerCase()}`} className="page-enter absolute inset-0 size-full object-cover" />
          : <div className="absolute inset-0 flex items-center justify-center font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink/40">No media yet</div>}
      </div>
      {tabs.length > 1 && (
        <div className="flex justify-center p-2.5 pb-1.5">
          <Seg label="What to show" value={tab} onChange={setTab} options={tabs.map(t => ({ id: t, label: t === '3d' ? <span className="flex items-center gap-1.5"><Box className="size-3.5" />3D</span> : MEDIA_LABEL[t].title }))} />
        </div>
      )}
    </Liquid>
  );
}

function Stats({ market, coin }: { market: Market | null; coin: CoinView }) {
  const cells = [
    { label: 'Price', value: usd(market?.priceUsd ?? null, false) },
    { label: 'Market cap', value: usd(market?.marketCapUsd ?? null) },
    { label: '24h volume', value: usd(market?.volume24hUsd ?? null) },
  ];
  return (
    <div className="glass rounded-[26px] p-4 sm:p-5">
      <dl className="grid grid-cols-3 gap-3">
        {cells.map(c => <div key={c.label}><dt className="stat-label !text-[10.5px]">{c.label}</dt><dd className="tnum mt-1.5 font-mono text-[19px] font-extrabold sm:text-[22px]">{c.value}</dd></div>)}
      </dl>
      {market?.curve !== null && market?.curve !== undefined && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[12.5px] font-bold"><span className="text-ink/55">{market.graduated ? 'Graduated from the bonding curve' : 'Bonding curve'}</span><span className="tnum font-mono">{Math.round(market.curve * 100)}%</span></div>
          <div className="track live mt-2"><span style={{ width: `${Math.max(2, market.curve * 100)}%` }} /></div>
        </div>
      )}
      <p className="mt-3.5 flex items-center gap-2 font-mono text-[10.5px] font-bold uppercase tracking-[0.1em] text-ink/40">
        {coin.preview ? 'Preview coin · no market' : market && market.source !== 'none' ? <><i className="pulse-dot size-1.5 rounded-full bg-up" />Live from {market.source === 'pump' ? 'pump.fun' : 'GeckoTerminal'} · {ago(market.updatedAt)}</> : 'No market data yet'}
      </p>
    </div>
  );
}

function FeeCard({ person }: { person: PublicPerson }) {
  const coin = person.coin!;
  const rows = coin.fees === 'cashback' ? [{ who: 'Traders (cashback)', bps: 10_000 }] : coin.sharing ? coin.sharing.map(s => ({ who: s.address === person.wallet ? person.displayName : shortAddress(s.address, 5), bps: s.bps })) : [{ who: person.displayName, bps: 10_000 }];
  return (
    <div className="glass rounded-[26px] p-4 sm:p-5">
      <p className="lab">Creator fees</p>
      <ul className="mt-3.5 grid gap-2">
        {rows.map(r => <li key={r.who} className="flex items-center justify-between gap-4 text-[15px] font-bold"><span className="truncate">{r.who}</span><span className="tnum font-mono font-extrabold">{pct(r.bps)}</span></li>)}
      </ul>
      <p className="mt-3 text-[13px] font-medium leading-relaxed text-ink/50">{coin.fees === 'cashback' ? 'Set at launch on pump.fun.' : coin.sharing ? 'Written into pump.fun fee sharing by the creator wallet.' : 'pump.fun pays the wallet that created this coin.'}</p>
    </div>
  );
}

function Report({ slug }: { slug: string }) {
  const [open, setOpen] = useState<boolean>(false); const [reason, setReason] = useState<string>(''); const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null); const toast = useToast();
  const send = async () => { setBusy(true); setError(null); try { await api(`/people/${slug}/report`, { body: { reason }, auth: false }); setOpen(false); setReason(''); toast('Report sent. Thank you.'); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-2 text-[13.5px] font-bold text-ink/45 hover:text-ink"><Flag className="size-3.5" />Report this page</button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Report this page">
        <p className="-mt-2 mb-4 text-[15px] font-medium leading-relaxed text-ink/60">Is this not the real person, or is something here not okay? Tell us what is wrong. Reports are reviewed by a human.</p>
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
  const candles = useCandles(slug, !!coin && !coin.preview);
  useEffect(() => { if (person) document.title = `${person.displayName} ($${person.ticker}) · PeoplePad`; return () => { document.title = 'PeoplePad · Tokenize yourself'; }; }, [person]);

  if (query.isLoading) return <div className="page flex min-h-[60vh] items-center justify-center"><span role="status" className="eyebrow flex items-center gap-2.5 text-ink/50"><Spinner />Loading</span></div>;
  if (!person) return (
    <div className="page flex min-h-[60vh] flex-col items-center justify-center text-center">
      <p className="lab">Not here</p><h1 className="display mt-4 text-[44px]">No one by that name.</h1>
      <p className="mt-3 max-w-md text-[16px] font-medium text-ink/60">This page does not exist, or the person withdrew it.</p>
      <Link to="/people" className="press btn mt-7 min-h-12 px-6 text-[15px]">See who is live<ArrowRight className="size-4" /></Link>
    </div>
  );
  const mine = me?.person?.slug === person.slug; const url = `${window.location.origin}/p/${person.slug}`;
  return (
    <div className="page pb-10 pt-8 sm:pt-12">
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,.92fr)_minmax(0,1.08fr)] lg:gap-10">
        <div className="lg:sticky lg:top-28"><Stage person={person} /></div>
        <div className="grid gap-4">
          <div>
            <p className="lab">{person.relationship === 'invited' ? 'Invited, then agreed' : 'Tokenized themself'} · {ago(person.publishedAt)}</p>
            <h1 className="display-wide mt-4 break-words text-[13vw] leading-[0.9] sm:text-[72px] xl:text-[88px]">{person.displayName}</h1>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <span className="num-badge !px-3.5 !py-2 !text-[14px]">${person.ticker}</span>
              {person.number <= GENESIS_SLOTS && <span className="chip"><i className="size-1.5 rounded-full bg-up" />Genesis #{pad3(person.number)}</span>}
              {person.x && <a href={`https://x.com/${person.x.handle}`} target="_blank" rel="noreferrer" className="press chip normal-case"><XLogo className="size-3" />@{person.x.handle}<BadgeCheck className="size-3.5 text-up" /></a>}
              {coin && <CopyChip value={coin.mint} label="Contract address">CA {shortAddress(coin.mint, 5)}</CopyChip>}
              {coin && !coin.preview && coin.signature && <a href={`https://solscan.io/tx/${coin.signature}`} target="_blank" rel="noreferrer" className="press chip normal-case">Launch tx<ExternalLink className="size-3.5 opacity-55" /></a>}
            </div>
            {person.bio && <p className="mt-5 max-w-2xl text-[18px] font-medium leading-relaxed text-ink/70">{person.bio}</p>}
            {person.x && <p className="mt-3 text-[13.5px] font-semibold text-ink/45">The X account was linked by signing in with X.</p>}
          </div>
          {coin && <Stats market={market} coin={coin} />}
          {coin && <TradePanel coin={coin} />}
          {coin && !coin.preview && (
            <div className="glass overflow-hidden rounded-[26px] p-2">
              <div className="flex items-center justify-between px-3 pb-1 pt-2"><p className="lab">Chart · 5 min</p><a href={`https://pump.fun/coin/${coin.mint}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[13px] font-bold text-ink/55 hover:text-ink">Open on pump.fun<ExternalLink className="size-3.5" /></a></div>
              {candles.data && candles.data.length > 1 ? <Suspense fallback={<div className="h-[300px]" />}><Chart candles={candles.data} className="h-[300px]" /></Suspense>
                : <div className="sunk m-1 flex h-[220px] items-center justify-center rounded-[20px] text-center font-mono text-[12px] font-bold uppercase tracking-[0.1em] text-ink/40">{candles.isLoading ? 'Loading candles' : 'No trades charted yet'}</div>}
            </div>
          )}
          {coin && <FeeCard person={person} />}
          <div className={cn('flex flex-wrap items-center justify-between gap-4 px-1 pt-2')}>
            <div className="flex flex-wrap items-center gap-2.5">
              <a href={xIntent(mine ? `I tokenized myself on PeoplePad. $${person.ticker}` : `${person.displayName} tokenized themself on PeoplePad. $${person.ticker}`, url)} target="_blank" rel="noreferrer" className="press btn min-h-11 px-5 text-[14px]"><Share2 className="size-4" />Share</a>
              {mine && <Link to="/tokenize" className="press btn-ghost min-h-11 px-5 text-[14px]">Manage my profile</Link>}
            </div>
            <Report slug={person.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, AtSign, BadgeCheck, Banknote, Briefcase, Check, ImagePlus, Lock, Megaphone, Radio, ScanFace, Target, X } from 'lucide-react';
import { MAX_LAUNCHER_BPS, cleanHandle, pct, tickerOf, validHandle, type PublicPerson, type Quote } from '@shared/types';
import { usePeople, useSolPrice, useTreasury } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { FRAMED, asset } from '@/lib/asset';
import { holdPhoto } from '@/lib/pending';
import { shortAddress, usd } from '@/lib/format';
import { Board } from '@/components/Board';
import { Callouts, useCallOut } from '@/components/Callouts';
import { FeeFlow, feeShares } from '@/components/FeeFlow';
import { Tick } from '@/components/Live';
import { Sequence } from '@/components/Sequence';
import { Change, photoOf } from '@/components/PersonCard';
import { ErrorNote, Seg, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';

export const NAME_KEY = 'peoplepad.name';

/** The example the scan sequence runs on until the visitor gives it their own face. An invented person. */
const EXAMPLES = [asset('brand/set-portrait.jpg')];

type Mode = 'me' | 'upload' | 'call';

/** The first screen: one line of what this is, three ways in, and the scan running on a face beside it. */
function Hero({ people, cap }: { people: number; cap: number | null }) {
  const navigate = useNavigate(); const { me, status } = useSession(); const callOut = useCallOut(); const sol = useSolPrice();
  const [mode, setMode] = useState<Mode>('me'); const picker = useRef<HTMLInputElement>(null); const [over, setOver] = useState<boolean>(false); const [live, setLive] = useState<boolean>(false);
  const [name, setName] = useState<string>(() => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const [photo, setPhoto] = useState<{ url: string; name: string } | null>(null); const [photoError, setPhotoError] = useState<string | null>(null);
  const [handle, setHandle] = useState<string>(''); const clean = cleanHandle(handle);
  const mine = me?.person?.state === 'live' && me.person.slug; const ticker = name.trim().length >= 2 ? tickerOf(name) : 'YOU';

  const take = (file: File | undefined | null) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) { setPhotoError('That file is not a photo. Use a JPEG or PNG.'); return; }
    if (file.size > 20_000_000) { setPhotoError('That photo is too large. Use one under 20 MB.'); return; }
    setPhotoError(null); holdPhoto(file); setPhoto(old => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(file), name: file.name }; }); setMode('upload');
  };
  const clear = () => { holdPhoto(null); setPhoto(old => { if (old) URL.revokeObjectURL(old.url); return null; }); };
  const start = (e?: FormEvent) => { e?.preventDefault(); try { sessionStorage.setItem(NAME_KEY, name.trim()); } catch { /* Private mode: the name is typed again on the next screen. */ } navigate('/tokenize'); };
  const call = (e: FormEvent) => { e.preventDefault(); if (!validHandle(clean)) return; void callOut.call(clean).then(ok => { if (ok) { setHandle(''); document.getElementById('callouts')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }); };
  const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); setOver(true); };
  const drop = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); };
  const bar = 'flex items-center gap-1.5 rounded-full border border-ink/15 bg-white p-1.5 shadow-card transition-colors focus-within:border-ink';
  const field = 'min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !px-3 !py-2 !text-[17px] !shadow-none';
  const sponsor = status?.sponsor;

  return (
    <section onDragOver={drag} onDragLeave={() => setOver(false)} onDrop={drop} className="page relative grid gap-6 pb-4 pt-5 lg:min-h-[640px] lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)] lg:gap-10 lg:pt-6 lg:[height:min(calc(100svh-84px),860px)]">
      <div className="enter flex min-w-0 flex-col justify-center">
        <p className="readout flex flex-wrap items-center gap-x-3 gap-y-1.5 text-ink/75">
          <Link to="/people" className="flex items-center gap-2 rounded-full bg-mist px-3 py-1.5 text-ink"><i className={cn('live-dot size-1.5 rounded-full', people > 0 ? 'bg-up' : 'bg-signal')} />{people > 0 ? <>{people} live{cap ? <> · {usd(cap)} cap</> : null}</> : 'Genesis #001 open'}</Link>
          <span>Human token protocol</span><span className="max-sm:hidden">Solana · pump.fun</span>
        </p>
        <h1 className="display mt-5 text-[15.5vw] leading-[0.86] sm:text-[clamp(64px,8.6vw,132px)]">Tokenize<br />anyone.</h1>
        <p className="mt-5 max-w-[520px] text-[17px] font-medium leading-snug text-ink/80 sm:text-[20px]">A face goes in. A 3D human and a live coin on Solana come out. Start with yourself, or call out anyone on X.</p>

        {mine ? (
          <Link to={`/p/${me.person!.slug}`} className="press cta-hero mt-7 min-h-14 self-start px-7 text-[16.5px]">Open my page<ArrowRight className="size-[18px]" /></Link>
        ) : (
          <div className="mt-7 max-w-[560px]">
            <Seg label="How to start" value={mode} onChange={setMode} options={[
              { id: 'me', label: <span className="flex items-center gap-1.5"><ScanFace className="size-4" />Scan me</span> },
              { id: 'upload', label: <span className="flex items-center gap-1.5"><ImagePlus className="size-4" />Upload</span> },
              { id: 'call', label: <span className="flex items-center gap-1.5"><Megaphone className="size-4" />Call out</span> },
            ]} />
            <div className="mt-3">
              {mode === 'me' && (
                <form onSubmit={start} className={cn(bar, 'slide-in')}>
                  <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Your name" aria-label="Your name" autoComplete="name" className={cn(field, '!pl-4')} />
                  {name.trim().length >= 2 && <span className="dots hidden shrink-0 rounded-full bg-mist px-3 py-1 text-[17px] sm:block">${ticker}</span>}
                  <button type="submit" className="press cta-hero min-h-12 shrink-0 px-5 text-[15.5px] sm:px-6">{live ? 'Tokenize me' : 'Scan my face'}<ArrowRight className="size-[18px]" /></button>
                </form>
              )}
              {mode === 'upload' && (
                photo ? (
                  <div className={cn(bar, 'slide-in !rounded-[26px]')}>
                    <span className="size-14 shrink-0 overflow-hidden rounded-[18px] bg-mist"><img src={photo.url} alt="" className="size-full object-cover" /></span>
                    <span className="min-w-0 flex-1 px-1"><span className="block truncate text-[15px] font-bold">{photo.name}</span><span className="block text-[13px] font-medium text-ink/70">Stays on this device until you agree.</span></span>
                    <button type="button" onClick={clear} aria-label="Remove this photo" className="press flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-mist"><X className="size-4" /></button>
                    <button type="button" onClick={() => start()} className="press cta-hero min-h-12 shrink-0 px-5 text-[15.5px]">Tokenize it<ArrowRight className="size-[18px]" /></button>
                  </div>
                ) : (
                  <button type="button" onClick={() => picker.current?.click()} className="press slide-in flex w-full items-center gap-3 rounded-[26px] border-2 border-dashed border-ink/25 bg-white p-3 text-left transition-colors hover:border-ink">
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink text-white"><ImagePlus className="size-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">Drop a photo of you anywhere on this page</span><span className="block text-[13.5px] font-medium text-ink/70">or tap to choose one. Face forward, even light.</span></span>
                  </button>
                )
              )}
              {mode === 'call' && (
                <form onSubmit={call} className={cn(bar, 'slide-in')}>
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-mist"><AtSign className="size-5" /></span>
                  <input value={handle} onChange={e => setHandle(e.target.value)} maxLength={60} placeholder="their X handle" aria-label="Their X handle" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={field} />
                  <button type="submit" disabled={callOut.busy || !validHandle(clean)} className="press cta-hero min-h-12 shrink-0 px-5 text-[15.5px] sm:px-6">{callOut.busy && <Spinner />}Call them out<ArrowRight className="size-[18px]" /></button>
                </form>
              )}
              <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} />
              <ErrorNote className="mt-3">{mode === 'upload' ? photoError : mode === 'call' ? callOut.error : null}</ErrorNote>
              <p className="mt-3 text-[14px] font-semibold text-ink/75">
                {mode === 'call' ? 'Their seat, coin and fees open the moment they verify with X. Nothing of theirs is made before that.'
                  : mode === 'upload' ? 'Your own photo. To tokenize someone else, call them out.'
                  : sponsor?.enabled ? 'About 3 minutes. The treasury pays for the launch. Creator fees go to your wallet.' : 'About 3 minutes. Your wallet signs, pump.fun launches, creator fees go to you.'}
              </p>
            </div>
          </div>
        )}
        <p className="readout mt-6 flex flex-wrap gap-x-4 gap-y-1 text-ink/65">
          {sol.data ? <span>SOL <Tick value={sol.data} className="text-ink">${sol.data.toFixed(2)}</Tick></span> : null}
          {sponsor ? <span>Launch {sponsor.sol} SOL{sol.data ? ` ≈ $${(sponsor.sol * sol.data).toFixed(2)}` : ''}{sponsor.enabled ? ' · paid by treasury' : ''}</span> : null}
          <span>Creator fee → your wallet</span>
        </p>
      </div>
      <Sequence examples={EXAMPLES} photo={photo?.url} ticker={ticker} canUseCamera={!FRAMED} onLive={setLive} className="enter min-h-[440px] max-lg:aspect-[4/4.6] lg:h-full" />
      {over && <div className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-[32px] border-[3px] border-dashed border-ink bg-white/85 text-[22px] font-bold backdrop-blur-sm"><ImagePlus className="mr-3 size-6" />Drop your photo</div>}
    </section>
  );
}

/** The strip under the header: everyone's coin, price and change, moving. Built only from quotes the board already has. */
function Tape({ people, quotes }: { people: PublicPerson[]; quotes: Record<string, Quote> }) {
  const rows = people.filter(p => quotes[p.slug]?.priceUsd); if (rows.length < 4) return null;
  const item = (p: PublicPerson, k: string) => { const q = quotes[p.slug]; const photo = photoOf(p); return (
    <Link key={k} to={`/p/${p.slug}`} className="tnum flex shrink-0 items-center gap-2 px-4 py-2 text-[13px] font-bold hover:bg-mist">
      {photo && <img src={photo} alt="" loading="lazy" className="size-5 rounded-full object-cover" />}<span>${p.ticker}</span><Tick value={q.priceUsd} className="text-ink/75">{usd(q.priceUsd, false)}</Tick><Change value={q.change24h} />
    </Link>
  ); };
  return (
    <div className="marquee-mask overflow-hidden border-b border-line bg-white" aria-label="Live prices">
      <div className="marquee" style={{ '--marquee': `${rows.length * 5}s` } as CSSProperties}>{rows.map(p => item(p, p.slug))}{rows.map(p => item(p, `${p.slug}-2`))}</div>
    </div>
  );
}

function LiveBoard() {
  return (
    <section className="page mt-16 sm:mt-24" id="board">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="editorial-title flex items-center gap-3"><i className="live-dot size-3 rounded-full bg-up" />Live now</h2>
        <Link to="/people" className="press flex shrink-0 items-center gap-1 pb-1 text-[15px] font-semibold hover:opacity-60">See everyone<ArrowRight className="size-4" /></Link>
      </div>
      <Board limit={10} />
    </section>
  );
}

function CalledOut() {
  return (
    <section className="page mt-10 scroll-mt-24 sm:mt-14" id="callouts">
      <Callouts lead={<>
        <p className="readout text-ink/65">Not tokenized yet · seats open</p>
        <h2 className="editorial-title mt-3">Called out</h2>
        <p className="mt-3 max-w-[560px] text-[17px] font-medium leading-snug text-ink/75">Name anyone on X. A call-out is a handle and a count: no picture, no 3D, no coin until they verify with X. Then the seat and every fee are theirs.</p>
      </>} />
    </section>
  );
}

function Money() {
  const { status } = useSession(); const treasury = useTreasury();
  const [mode, setMode] = useState<'self' | 'split' | 'cashback'>('self'); const [inviter, setInviter] = useState<number>(1000);
  const shares = feeShares(mode, inviter, status?.platform.wallet ? status.platform.bps : 0, true);
  const on = !!status?.sponsor.enabled; const sol = status?.sponsor.sol ?? 0.03; const wallet = treasury.data?.wallet ?? null;
  return (
    <section className="page mt-20 sm:mt-28" id="fees">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="relative overflow-hidden rounded-[28px] bg-ink p-6 text-white sm:p-10">
          <p className="tnum flex items-center gap-2 text-[13.5px] font-bold text-white/80"><i className={cn('size-2 rounded-full', on ? 'live-dot bg-[#3DDC97]' : 'bg-white/40')} />Treasury · {on ? (status?.preview ? 'simulated in this preview' : 'paying launches') : 'not switched on yet'}</p>
          <h2 className="editorial-title mt-4">The launch<br />is on us.</h2>
          <p className="mt-4 max-w-md text-[17px] font-medium leading-relaxed text-white/80">The treasury sends {sol} SOL to your wallet, enough to create your coin. Your wallet still creates it, so you stay the creator and every creator fee stays yours.</p>
          <dl className="tnum mt-8 grid grid-cols-3 gap-4 border-t border-white/15 pt-5">
            <div><dt className="text-[13px] font-semibold text-white/65">Per launch</dt><dd className="mt-1 text-[22px] font-bold">{sol} SOL</dd></div>
            <div><dt className="text-[13px] font-semibold text-white/65">You pay</dt><dd className="mt-1 text-[22px] font-bold">{on ? '0' : 'Network fee'}</dd></div>
            <div><dt className="text-[13px] font-semibold text-white/65">{treasury.data?.sol !== null && treasury.data?.sol !== undefined ? 'Balance' : 'Per person'}</dt><dd className="mt-1 text-[22px] font-bold">{treasury.data?.sol !== null && treasury.data?.sol !== undefined ? `${treasury.data.sol.toFixed(2)} SOL` : 'Once'}</dd></div>
          </dl>
          {wallet && <a href={`https://solscan.io/account/${wallet}`} target="_blank" rel="noreferrer" className="tnum mt-5 inline-flex items-center gap-1.5 text-[13.5px] font-bold text-white/80 hover:text-white">Treasury wallet {shortAddress(wallet, 5)}<ArrowRight className="size-3.5 -rotate-45" /></a>}
        </div>
        <div className="rounded-[28px] bg-mist p-6 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[26px] font-bold tracking-[-0.03em] sm:text-[30px]">Where the fees go</h2>
            <Seg label="Where creator fees go" value={mode} onChange={setMode} options={[{ id: 'self', label: 'To me' }, { id: 'split', label: 'Share' }, { id: 'cashback', label: 'Cashback' }]} />
          </div>
          <div className="mt-6 rounded-[22px] bg-white p-5 shadow-card sm:p-6">
            <FeeFlow shares={shares} />
            {mode === 'split' && (
              <div className="slide-in mt-5">
                <label className="flex items-center justify-between"><span>Share with whoever called you</span><span className="tnum text-[16px] font-bold">{pct(inviter)}</span></label>
                <input type="range" min={0} max={MAX_LAUNCHER_BPS} step={100} value={inviter} onChange={e => setInviter(Number(e.target.value))} className="mt-3 w-full !rounded-full !border-0 !p-0 !shadow-none accent-[#0B0B0C]" aria-label="Inviter share" />
              </div>
            )}
          </div>
          <ul className="mt-5 grid gap-2 text-[15px] font-semibold">
            {['pump.fun pays the creator fee to the wallet that made the coin. That wallet is yours.', 'A split is written on pump.fun by your wallet, not kept in our database.', 'PeoplePad never holds your coin, your fees or your keys.'].map(t => <li key={t} className="flex gap-2.5"><Check className="mt-0.5 size-[18px] shrink-0 text-up" strokeWidth={3} />{t}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

const SOON = [
  { icon: AtSign, title: 'Fees to an X handle', line: 'Fees wait for a person who has no wallet yet.' },
  { icon: Radio, title: 'Go live', line: 'Stream from your page. Holders watch, tip and trade.' },
  { icon: BadgeCheck, title: 'Human bonus', line: 'Rewards for coins with a proven real person behind them.' },
  { icon: Banknote, title: 'Salary streams', line: 'Get paid by the second, in SOL or in your own coin.' },
  { icon: Target, title: 'Missions', line: 'Holders fund a goal. You deliver it on camera.' },
  { icon: Briefcase, title: 'Brand deals', line: 'License your 3D human on your terms, paid on-chain.' },
];

function Soon() {
  return (
    <section className="page mt-20 sm:mt-28" id="soon">
      <h2 className="text-[26px] font-bold tracking-[-0.03em] sm:text-[30px]">Locked for now</h2>
      <ul className="mt-5 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
        {SOON.map(s => (
          <li key={s.title} className="flex items-center gap-3.5 border-t border-line py-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-mist"><s.icon className="size-4" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[15.5px] font-bold tracking-[-0.01em]">{s.title}</span><span className="block text-[14px] font-medium leading-snug text-ink/75">{s.line}</span></span>
            <Lock className="size-4 shrink-0 text-ink/45" aria-label="Not available yet" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  const { status } = useSession(); const board = usePeople(60, !!status?.preview);
  const people = board.data?.people ?? []; const quotes = board.data?.quotes ?? {};
  const cap = useMemo(() => { const sum = people.reduce((n, p) => n + (quotes[p.slug]?.capUsd ?? 0), 0); return sum > 0 ? sum : null; }, [people, quotes]);
  return (
    <>
      <Tape people={people} quotes={quotes} />
      <Hero people={status?.people ?? people.length} cap={cap} />
      <CalledOut />
      {people.length > 0 && <LiveBoard />}
      <Money />
      <Soon />
    </>
  );
}

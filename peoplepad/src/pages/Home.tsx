import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, AtSign, BadgeCheck, Banknote, Briefcase, Camera, Check, ImagePlus, Lock, Megaphone, Radio, ScanFace, Target, X } from 'lucide-react';
import { MAX_LAUNCHER_BPS, cleanHandle, pct, tickerOf, validHandle, type PublicPerson, type Quote } from '@shared/types';
import { usePeople, useTreasury } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { asset } from '@/lib/asset';
import { holdPhoto } from '@/lib/pending';
import { shortAddress, usd } from '@/lib/format';
import { useInView } from '@/hooks/use-in-view';
import { Board } from '@/components/Board';
import { Callouts, useCallOut } from '@/components/Callouts';
import { FeeFlow, feeShares } from '@/components/FeeFlow';
import { LiveSpark, Tick } from '@/components/Live';
import { Change, photoOf, signed } from '@/components/PersonCard';
import { PointCloud } from '@/three/PointCloud';
import { ErrorNote, Seg, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';

export const NAME_KEY = 'peoplepad.name';

interface Face { src: string; to?: string; ticker?: string; change?: number | null }
/** Stand-in photos for the wall while fewer than eight real people are live. They carry no name and no coin. */
const EXAMPLES: Face[] = ['01', '10', '09', '14', '11', '02', '06', '13', '16', '05', '08', '12'].map(n => ({ src: asset(`people/${n}.jpg`) }));
const COLUMNS = 7; const PER_COLUMN = 5;

/** The moving wall behind the first screen: columns of faces drifting up and down, each with its ticker in glass. */
function Wall({ faces }: { faces: Face[] }) {
  const columns = useMemo(() => Array.from({ length: COLUMNS }, (_, c) => Array.from({ length: PER_COLUMN }, (_, i) => faces[(c * PER_COLUMN + i) % faces.length])), [faces]);
  return (
    <div className="absolute inset-0 -mx-3 grid grid-cols-3 gap-3 !grid-cols-[repeat(3,minmax(0,1fr))] md:!grid-cols-[repeat(5,minmax(0,1fr))] xl:!grid-cols-[repeat(7,minmax(0,1fr))]" aria-hidden>
      {columns.map((col, c) => (
        <div key={c} className={cn('relative', c >= 3 && 'hidden md:block', c >= 5 && 'md:hidden xl:block')}>
          <div className={cn('rise gap-3', c % 2 === 1 && 'down')} style={{ '--rise': `${64 + (c * 13) % 30}s` } as CSSProperties}>
            {[...col, ...col].map((f, i) => (
              <div key={i} className="relative aspect-[4/5] shrink-0 overflow-hidden rounded-[22px] bg-mist">
                <img src={f.src} alt="" decoding="async" loading={i < PER_COLUMN ? 'eager' : 'lazy'} className="absolute inset-0 size-full object-cover" />
                {f.ticker && <span className="lg-dark tnum absolute bottom-2 left-2 flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold">${f.ticker}{f.change !== null && f.change !== undefined && <span className={f.change >= 0 ? 'text-[#3DDC97]' : 'text-[#FF7A7D]'}>{signed(f.change)}</span>}</span>}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

type Mode = 'me' | 'upload' | 'call';

/** The console in front of the wall: one line of what this is, and three ways in. */
function Console({ people, cap, dropped }: { people: number; cap: number | null; dropped: { file: File; n: number } | null }) {
  const navigate = useNavigate(); const { me, status } = useSession(); const callOut = useCallOut();
  const [mode, setMode] = useState<Mode>('me'); const box = useRef<HTMLDivElement>(null); const picker = useRef<HTMLInputElement>(null);
  const [name, setName] = useState<string>(() => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const [photo, setPhoto] = useState<{ url: string; name: string } | null>(null); const [photoError, setPhotoError] = useState<string | null>(null);
  const [handle, setHandle] = useState<string>(''); const clean = cleanHandle(handle);
  const live = me?.person?.state === 'live' && me.person.slug;

  const take = (file: File | undefined | null) => {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type)) { setPhotoError('That file is not a photo. Use a JPEG or PNG.'); return; }
    if (file.size > 20_000_000) { setPhotoError('That photo is too large. Use one under 20 MB.'); return; }
    setPhotoError(null); holdPhoto(file); setPhoto(old => { if (old) URL.revokeObjectURL(old.url); return { url: URL.createObjectURL(file), name: file.name }; }); setMode('upload');
  };
  useEffect(() => { if (dropped) take(dropped.file); }, [dropped]); // eslint-disable-line react-hooks/exhaustive-deps
  const clear = () => { holdPhoto(null); setPhoto(old => { if (old) URL.revokeObjectURL(old.url); return null; }); };
  const start = (e?: FormEvent) => { e?.preventDefault(); try { sessionStorage.setItem(NAME_KEY, name.trim()); } catch { /* Private mode: the name is typed again on the next screen. */ } navigate('/tokenize'); };
  const call = (e: FormEvent) => { e.preventDefault(); if (!validHandle(clean)) return; void callOut.call(clean).then(ok => { if (ok) { setHandle(''); document.getElementById('callouts')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }); };
  const glow = (e: ReactPointerEvent) => { const el = box.current; if (!el || e.pointerType === 'touch') return; const r = el.getBoundingClientRect(); el.style.setProperty('--mx', `${e.clientX - r.left}px`); el.style.setProperty('--my', `${e.clientY - r.top}px`); };
  const bar = 'flex items-center gap-1.5 rounded-full border border-ink/10 bg-white p-1.5 shadow-card transition-colors focus-within:border-ink';
  const field = 'min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !px-2 !py-2 !text-[17px] !shadow-none';

  return (
    <div ref={box} onPointerMove={glow} className="lg enter relative mx-auto w-full max-w-[680px] rounded-[36px] px-5 pb-6 pt-6 text-center sm:px-10 sm:pb-8 sm:pt-7">
      <Link to="/people" className="tnum inline-flex items-center gap-2 rounded-full bg-white/70 px-3 py-1.5 text-[13px] font-bold ring-1 ring-ink/10">
        <i className={cn('live-dot size-2 rounded-full', people > 0 ? 'bg-up' : 'bg-signal')} />
        {people > 0 ? <>{people} {people === 1 ? 'person' : 'people'} live{cap ? <> · <Tick value={cap}>{usd(cap)}</Tick> total cap</> : null}</> : 'Genesis #001 is open'}
      </Link>
      <h1 className="display mt-4 text-[15vw] leading-[0.9] sm:text-[clamp(60px,12svh,96px)]">Tokenize<br />anyone.</h1>
      <p className="mx-auto mt-4 max-w-[500px] text-[16.5px] font-medium leading-snug text-ink/80 sm:text-[19px]">A face goes in. A 3D human and a live coin on Solana come out. Start with yourself, or call out anyone on X.</p>

      {live ? (
        <Link to={`/p/${me.person!.slug}`} className="press cta-hero mt-7 min-h-14 px-7 text-[16.5px]">Open my page<ArrowRight className="size-[18px]" /></Link>
      ) : (
        <div className="mt-5 sm:mt-6">
          <Seg label="How to start" value={mode} onChange={setMode} className="!bg-ink/[0.07]" options={[
            { id: 'me', label: <span className="flex items-center gap-1.5"><ScanFace className="size-4" />Scan me</span> },
            { id: 'upload', label: <span className="flex items-center gap-1.5"><ImagePlus className="size-4" />Upload</span> },
            { id: 'call', label: <span className="flex items-center gap-1.5"><Megaphone className="size-4" />Call out</span> },
          ]} />
          <div className="mx-auto mt-3 max-w-[540px] text-left">
            {mode === 'me' && (
              <form onSubmit={start} className={cn(bar, 'slide-in')}>
                <span className="hidden size-12 shrink-0 items-center justify-center rounded-full bg-mist sm:flex"><Camera className="size-5" /></span>
                <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Your name" aria-label="Your name" autoComplete="name" className={cn(field, 'max-sm:!pl-4')} />
                {name.trim().length >= 2 && <span className="tnum hidden shrink-0 rounded-full bg-mist px-2.5 py-1 text-[13px] font-bold sm:block">${tickerOf(name)}</span>}
                <button type="submit" className="press cta-hero min-h-11 shrink-0 px-5 text-[15.5px] sm:min-h-12 sm:px-6">Scan my face<ArrowRight className="size-[18px]" /></button>
              </form>
            )}
            {mode === 'upload' && (
              photo ? (
                <div className={cn(bar, 'slide-in !rounded-[26px]')}>
                  <span className="relative size-16 shrink-0 overflow-hidden rounded-[18px] bg-mist"><img src={photo.url} alt="" className="size-full object-cover" /><i className="scanline !animate-none" style={{ animation: 'scan-down 1.6s cubic-bezier(.65,0,.35,1) infinite' }} /></span>
                  <span className="min-w-0 flex-1 px-1"><span className="block truncate text-[15px] font-bold">{photo.name}</span><span className="block text-[13px] font-medium text-ink/70">Stays on this device until you agree.</span></span>
                  <button type="button" onClick={clear} aria-label="Remove this photo" className="press flex size-10 shrink-0 items-center justify-center rounded-full hover:bg-mist"><X className="size-4" /></button>
                  <button type="button" onClick={() => start()} className="press cta-hero min-h-12 shrink-0 px-5 text-[15.5px]">Tokenize it<ArrowRight className="size-[18px]" /></button>
                </div>
              ) : (
                <button type="button" onClick={() => picker.current?.click()} className="press slide-in flex w-full items-center gap-3 rounded-[26px] border-2 border-dashed border-ink/25 bg-white/70 p-3 text-left transition-colors hover:border-ink">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-ink text-white"><ImagePlus className="size-5" /></span>
                  <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold">Drop a photo of you anywhere on this page</span><span className="block text-[13.5px] font-medium text-ink/70">or tap to choose one. Face forward, even light.</span></span>
                </button>
              )
            )}
            {mode === 'call' && (
              <form onSubmit={call} className={cn(bar, 'slide-in')}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mist sm:size-12"><AtSign className="size-5" /></span>
                <input value={handle} onChange={e => setHandle(e.target.value)} maxLength={60} placeholder="their X handle" aria-label="Their X handle" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={field} />
                <button type="submit" disabled={callOut.busy || !validHandle(clean)} className="press cta-hero min-h-11 shrink-0 px-5 text-[15.5px] sm:min-h-12 sm:px-6">{callOut.busy && <Spinner />}Call them out<ArrowRight className="size-[18px]" /></button>
              </form>
            )}
            <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={e => { take(e.target.files?.[0]); e.target.value = ''; }} />
            <ErrorNote className="mt-3">{mode === 'upload' ? photoError : mode === 'call' ? callOut.error : null}</ErrorNote>
            <p className="mt-3 text-center text-[13.5px] font-semibold text-ink/75">
              {mode === 'call' ? 'Their seat, coin and fees open the moment they verify with X. Nothing of theirs is made before that.'
                : mode === 'upload' ? 'Your own photo. To tokenize someone else, call them out.'
                : status?.sponsor.enabled ? 'About 3 minutes. The treasury pays for the launch. Creator fees go to your wallet.' : 'About 3 minutes. Your wallet signs, pump.fun launches, creator fees go to you.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Hero({ faces, people, cap }: { faces: Face[]; people: number; cap: number | null }) {
  const [over, setOver] = useState<boolean>(false); const [dropped, setDropped] = useState<{ file: File; n: number } | null>(null);
  const drag = (e: DragEvent) => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); setOver(true); };
  const drop = (e: DragEvent) => { if (!e.dataTransfer?.files.length) return; e.preventDefault(); setOver(false); setDropped(d => ({ file: e.dataTransfer.files[0], n: (d?.n ?? 0) + 1 })); };
  return (
    <section onDragOver={drag} onDragLeave={() => setOver(false)} onDrop={drop} className="relative flex min-h-[600px] items-center overflow-hidden px-3 py-6 sm:px-6 [height:min(calc(100svh-104px),840px)]">
      <Wall faces={faces} />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_46%_56%_at_50%_50%,rgba(255,255,255,.94)_0%,rgba(255,255,255,.86)_55%,transparent_100%)] max-md:bg-[radial-gradient(ellipse_90%_52%_at_50%_50%,rgba(255,255,255,.94)_0%,rgba(255,255,255,.86)_60%,transparent_100%)]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-white to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-white to-transparent" />
      <div className="relative w-full"><Console people={people} cap={cap} dropped={dropped} /></div>
      {over && <div className="pointer-events-none absolute inset-3 z-10 flex items-center justify-center rounded-[32px] border-[3px] border-dashed border-ink bg-white/80 text-[22px] font-bold backdrop-blur-sm"><ImagePlus className="mr-3 size-6" />Drop your photo</div>}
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
    <section className="page mt-6 sm:mt-8" id="board">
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
    <section className="page mt-20 scroll-mt-24 sm:mt-28" id="callouts">
      <Callouts lead={<>
        <h2 className="editorial-title">Called out</h2>
        <p className="mt-3 max-w-[560px] text-[17px] font-medium leading-snug text-ink/75">Name anyone on X. They are not here yet, and nothing of theirs exists here. The seat, the coin and every fee open the moment they verify with X.</p>
      </>} />
    </section>
  );
}

const STAGES = [
  { title: 'Capture', line: '478 face points tracked on your own device. One frame leaves it.', read: '478 pts · on device' },
  { title: 'Likeness', line: 'A portrait, a full body and a character, generated from that frame.', read: '3 images' },
  { title: '3D human', line: 'A textured model you can spin, download and use anywhere.', read: 'GLB · about 90 s' },
  { title: 'Coin', line: 'Created on pump.fun by your wallet. You are the creator. The fees are yours.', read: 'Solana · pump.fun' },
];
const DEMO_SPARK = [4, 4.4, 4.1, 4.9, 5.6, 5.2, 6.1, 6.8, 6.3, 7.4, 8.1, 7.7, 8.8, 9.6, 9.1, 10.4, 11.2, 10.8, 12.1, 13];

/** Face in, coin out: the four stages, played on a loop. Pick a row to hold it there. */
function Machine() {
  const [step, setStep] = useState<number>(0); const [held, setHeld] = useState<boolean>(false); const wrap = useRef<HTMLDivElement>(null); const visible = useInView(wrap, '0px');
  useEffect(() => { if (held || !visible) return; const t = window.setInterval(() => setStep(s => (s + 1) % STAGES.length), 3200); return () => window.clearInterval(t); }, [held, visible]);
  return (
    <section className="page mt-20 sm:mt-28" id="how">
      <div ref={wrap} className="grid items-center gap-8 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-16">
        <div className="relative mx-auto aspect-square w-full max-w-[520px] overflow-hidden rounded-[32px] bg-[#E9E9E5] shadow-pop">
          <img src={asset('brand/set-portrait.jpg')} alt="" className="absolute inset-0 size-full object-cover" />
          {step === 0 && <i key="s0" className="scanline" style={{ animation: 'scan-down 1.6s cubic-bezier(.65,0,.35,1) infinite' }} />}
          {step >= 1 && <img key="s1" src={asset('brand/set-cartoon.jpg')} alt="" className="wipe absolute inset-0 size-full object-cover" />}
          {step >= 2 && <div key="s2" className="wipe absolute inset-0 bg-[#ECECE8]">{step === 2 && <PointCloud src={asset('models/human.json')} mode="assemble" className="absolute inset-0 size-full" size={1.9} speed={0.6} />}</div>}
          {step >= 3 && <img key="s3" src={asset('brand/set-coin.jpg')} alt="" className="wipe absolute inset-0 size-full object-cover" />}
          <div className="viewfinder pointer-events-none absolute inset-5"><span /><span /><span /><span /></div>
          <span className="lg-dark tnum absolute left-4 top-4 flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-bold"><i className="live-dot size-1.5 rounded-full bg-[#3DDC97]" />{String(step + 1).padStart(2, '0')} · {STAGES[step].read}</span>
          {step === 3 && (
            <div className="lg-dark card-pop absolute inset-x-4 bottom-4 rounded-[20px] p-4">
              <div className="flex items-center justify-between text-[16px] font-bold"><span>$DARIO</span><span className="tnum text-[#3DDC97]">+212%</span></div>
              <LiveSpark points={DEMO_SPARK} up tone="dark" className="mt-2 h-10 w-full" />
            </div>
          )}
        </div>
        <div>
          <h2 className="editorial-title">Face in.<br />Coin out.</h2>
          <ol className="mt-7">
            {STAGES.map((s, i) => (
              <li key={s.title}>
                <button type="button" onClick={() => { setStep(i); setHeld(true); }} aria-pressed={step === i} className={cn('relative flex w-full items-start gap-4 border-t border-line py-4 text-left transition-opacity duration-300', step === i ? 'opacity-100' : 'opacity-45 hover:opacity-80')}>
                  <span className="tnum w-7 shrink-0 pt-0.5 text-[15px] font-bold">{String(i + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1"><span className="block text-[21px] font-bold tracking-[-0.02em]">{s.title}</span><span className="mt-1 block max-w-[460px] text-[15.5px] font-medium leading-snug text-ink/80">{s.line}</span></span>
                  {step === i && !held && <i key={`p${i}`} className="bar-grow absolute inset-x-0 top-[-1px] h-[2px] bg-ink" style={{ animationDuration: '3.2s', animationTimingFunction: 'linear' }} />}
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[12.5px] font-medium text-ink/65">The example is an invented person. The number on the coin is an illustration.</p>
          <Link to="/tokenize" className="press cta-hero mt-6 min-h-12 px-6 text-[15.5px]"><ScanFace className="size-[18px]" />Run it on me</Link>
        </div>
      </div>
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
  const faces = useMemo<Face[]>(() => {
    const live = people.flatMap(p => { const src = photoOf(p); return src ? [{ src, to: `/p/${p.slug}`, ticker: p.ticker, change: quotes[p.slug]?.change24h ?? null }] : []; });
    return live.length >= 8 ? live : EXAMPLES;
    // The wall is laid out once per set of people: it should not reshuffle every time a price ticks.
  }, [people.map(p => p.slug).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const cap = useMemo(() => { const sum = people.reduce((n, p) => n + (quotes[p.slug]?.capUsd ?? 0), 0); return sum > 0 ? sum : null; }, [people, quotes]);
  return (
    <>
      <Tape people={people} quotes={quotes} />
      <Hero faces={faces} people={status?.people ?? people.length} cap={cap} />
      {faces === EXAMPLES && !board.isLoading && <p className="-mt-2 mb-4 text-center text-[12.5px] font-medium text-ink/65">The photos on the wall are invented people.</p>}
      <LiveBoard />
      <CalledOut />
      <Machine />
      <Money />
      <Soon />
    </>
  );
}

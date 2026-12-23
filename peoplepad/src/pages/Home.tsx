import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, AtSign, BadgeCheck, Banknote, Briefcase, Camera, CameraOff, FileBadge, Fingerprint, Lock, Radio, ScanFace, ShieldCheck, Sparkles, Target, Undo2, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { useActivity, usePeople, useTreasury } from '@/lib/queries';
import { useArScan } from '@/lib/arScan';
import { ago, pad3, shortAddress } from '@/lib/format';
import { MAX_LAUNCHER_BPS, pct, tickerOf } from '@shared/types';
import { Reveal } from '@/three/Reveal';
import { FeeFlow, feeShares } from '@/components/FeeFlow';
import { Avatar, CopyChip, Liquid, SampleTag, SectionHead, Seg, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';

const LiquidFace = lazy(() => import('@/three/LiquidFace'));

export const NAME_KEY = 'peoplepad.name';
const delay = (ms: number): CSSProperties => ({ '--delay': `${ms}ms` } as CSSProperties);

/** The camera for the mirror on the home page. It only runs after a tap, and the picture never leaves the device. */
function useMirrorCamera() {
  const video = useRef<HTMLVideoElement>(null); const stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState<boolean>(false); const [asking, setAsking] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const stop = useCallback(() => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; if (video.current) video.current.srcObject = null; setOn(false); }, []);
  const start = useCallback(async () => {
    setError(null); setAsking(true);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      const v = video.current; if (!v) { s.getTracks().forEach(t => t.stop()); return; }
      stream.current = s; v.srcObject = s; await v.play().catch(() => undefined); setOn(true);
    } catch { setError('The camera is blocked. Allow it for this site to see yourself here.'); }
    finally { setAsking(false); }
  }, []);
  useEffect(() => stop, [stop]);
  return { video, on, asking, error, start, stop };
}

function Hero() {
  const navigate = useNavigate(); const { status, me } = useSession();
  const [name, setName] = useState<string>(() => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const ticker = useMemo(() => tickerOf(name), [name]);
  const slots = status?.genesis.slots ?? 100; const next = (status?.genesis.taken ?? 0) + 1;
  const keep = 10_000 - (status?.platform.wallet ? status.platform.bps : 0);
  const submit = (e: FormEvent) => { e.preventDefault(); try { sessionStorage.setItem(NAME_KEY, name.trim()); } catch { /* ignore */ } navigate('/tokenize'); };
  const mine = me?.person;
  const cam = useMirrorCamera(); const ar = useArScan(cam.on ? 'face' : null, cam.video);
  const seen = cam.on && ar.info.found; const waking = cam.asking || (cam.on && ar.status === 'loading');

  return (
    <section className="relative">
      <div className="page relative grid items-center gap-2 pb-8 lg:min-h-[calc(100svh-92px)] lg:grid-cols-[minmax(0,1.02fr)_minmax(0,.98fr)] lg:gap-0 lg:pb-14">
        {/* The mirror */}
        <div className="relative h-[35svh] min-h-[270px] sm:h-[44svh] lg:order-2 lg:h-[min(84svh,880px)]">
          <div className="mirror-floor absolute inset-x-[24%] bottom-[2%] h-9 lg:bottom-[5%]" aria-hidden />
          <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center"><div className="chrome size-44 rounded-full opacity-70 blur-2xl" /></div>}>
            <LiquidFace className="enter absolute inset-x-[-8%] inset-y-[-13%] sm:inset-y-[-4%] lg:inset-x-[-14%] lg:inset-y-[-6%]" live={cam.on} source={ar.frame} video={cam.video} lean={-0.16} />
          </Suspense>
          <video ref={cam.video} playsInline muted className="pointer-events-none absolute size-px opacity-0" aria-hidden />

          <div className="enter absolute left-1 top-3 z-10 sm:left-3 lg:left-[4%] lg:top-[9%]" style={delay(500)}>
            <button type="button" onClick={() => (cam.on ? cam.stop() : void cam.start())} aria-pressed={cam.on} disabled={waking && !cam.on} className="press liquid flex min-h-[52px] items-center gap-3 rounded-full py-1.5 pl-1.5 pr-5 text-left text-[15px] font-bold">
              <span className="orb size-10">{waking ? <Spinner /> : cam.on ? <CameraOff className="size-[18px]" /> : <Camera className="size-[18px]" />}</span>
              <span className="leading-tight">{cam.on ? (seen ? 'That is you' : waking ? 'Waking the mirror' : 'Look into it') : 'See yourself in it'}<span className="block text-[12.5px] font-semibold text-ink/70">{cam.on ? 'Live on your device. Tap to stop.' : 'Your camera, never uploaded'}</span></span>
            </button>
            {cam.error && <p role="alert" className="raised mt-2 max-w-[260px] rounded-2xl px-3.5 py-2.5 text-[13px] font-semibold">{cam.error}</p>}
          </div>

          <Liquid tilt={8} className="float-y absolute bottom-[-4%] right-0 z-10 flex items-center gap-3 rounded-[26px] py-2 pl-2 pr-4 sm:bottom-[7%] sm:left-[2%] sm:right-auto sm:py-2.5 sm:pl-2.5 sm:pr-5 lg:bottom-[15%] lg:left-[-3%]" style={delay(-1500)}>
            <span className="chrome flex size-12 items-center justify-center rounded-full text-[19px] font-extrabold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.8),0_8px_16px_-8px_rgba(10,22,70,.7)] [text-shadow:0_1px_2px_rgba(6,7,10,.7)]">$</span>
            <span className="leading-tight"><span key={ticker} className="card-pop block text-[19px] font-extrabold tracking-[-0.02em]">${ticker}</span><span className="block text-[13px] font-semibold text-ink/70">your coin, not minted yet</span></span>
          </Liquid>

          <Liquid tilt={8} className="float-y absolute right-0 top-[38%] z-10 hidden w-[212px] rounded-[26px] p-4 sm:block lg:right-[-1%]" style={delay(-4200)}>
            <p className="text-[13px] font-bold">Creator fees</p>
            <div className="track live mt-2.5"><span className="bar-grow" style={{ width: `${keep / 100}%` }} /></div>
            <p className="mt-2.5 flex items-baseline justify-between"><span className="text-[13px] font-semibold text-ink/70">to your wallet</span><span className="tnum text-[22px] font-extrabold tracking-[-0.03em]">{pct(keep)}</span></p>
          </Liquid>
        </div>

        {/* The pitch */}
        <div className="relative z-10 lg:order-1 lg:pr-6">
          <h1 className="display-wide text-[15.5vw] sm:text-[104px] lg:text-[clamp(88px,9.2vw,148px)]">
            {['Tokenize', 'yourself.'].map((w, i) => <span key={w} className="word-in block" style={delay(80 + i * 120)}>{w}</span>)}
          </h1>
          <p className="enter mt-5 max-w-[560px] text-[17.5px] font-medium leading-[1.45] text-ink/80 sm:mt-8 sm:text-[23px]" style={delay(340)}>
            Scan your face. Get a 3D double, a cartoon and your own coin on Solana. Your wallet launches it, so the fees are yours.
          </p>

          {mine ? (
            <div className="enter mt-8" style={delay(440)}>
              <Link to={mine.state === 'live' && mine.slug ? `/p/${mine.slug}` : '/tokenize'} className="press cta-hero min-h-[68px] py-2 pl-2 pr-8 text-[18px]">
                <span className="orb size-[52px]"><ScanFace className="size-6" /></span>{mine.state === 'live' ? 'Open my page' : 'Continue my scan'}<ArrowRight className="size-5" />
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="enter mt-6 max-w-[560px] sm:mt-8" style={delay(440)}>
              <Liquid className="flex items-center gap-2 rounded-full p-2">
                <label className="relative flex min-w-0 flex-1 items-center">
                  <span className="sr-only">Your name</span>
                  <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Your name" autoComplete="name" className="!h-[56px] w-full !rounded-full !border-0 !bg-white/70 !pl-5 !pr-4 !text-[17px] !font-bold !shadow-none focus:!bg-white sm:!h-[60px] sm:!pl-6 sm:!pr-28 sm:!text-[18px]" />
                  <span aria-live="polite" key={ticker} className="card-pop num-badge pointer-events-none absolute right-2.5 hidden !px-3 !py-2 !text-[13.5px] sm:inline-flex">${ticker}</span>
                </label>
                <button type="submit" className="press cta-hero min-h-[56px] shrink-0 justify-center whitespace-nowrap py-1.5 pl-1.5 pr-5 text-[16px] sm:min-h-[60px] sm:pr-7 sm:text-[17px]">
                  <span className="orb size-11 sm:size-12"><ScanFace className="size-5" /></span>Scan me<ArrowRight className="hidden size-4 sm:block" />
                </button>
              </Liquid>
            </form>
          )}

          <p className="enter mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 pl-1 text-[15px] font-bold" style={delay(540)}>
            <span className="flex items-center gap-2"><i className="pulse-dot size-2 rounded-full bg-up" />Genesis #{pad3(next <= slots ? next : slots)} is open</span>
            <span className="text-ink/75">Free to start</span><span className="text-ink/75">About 3 minutes</span><span className="text-ink/75">Launches on pump.fun</span>
          </p>
        </div>
      </div>
    </section>
  );
}

function Proof() {
  const { status } = useSession(); const people = usePeople(12); const activity = useActivity();
  const slots = status?.genesis.slots ?? 100; const taken = status?.genesis.taken ?? 0; const list = people.data ?? []; const events = activity.data ?? [];
  return (
    <section className="page mt-16 sm:mt-24">
      <Reveal>
        <div className="glass overflow-hidden rounded-[40px]">
          <div className="relative h-[150px] sm:h-[230px]"><img src="/brand/seat.jpg" alt="" loading="lazy" decoding="async" className="size-full object-cover" /><div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white/70 to-transparent" aria-hidden /><SampleTag className="absolute left-4 top-4">Illustration</SampleTag></div>
        <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:gap-14">
          <div>
            <p className="lab">Genesis 100</p>
            <p className="display mt-5 text-[84px] leading-[0.85] sm:text-[120px]"><span className="tnum">{taken}</span><span className="text-[0.42em] tracking-[-0.03em]"> of {slots}</span></p>
            <p className="mt-5 max-w-md text-[17px] font-medium leading-relaxed text-ink/80">The first {slots} people to launch keep a Genesis number on their page for good. {taken === 0 ? 'Nobody has launched yet, so number 001 is open.' : `${slots - taken} numbers are still open.`}</p>
            <div className="mt-7 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-[5px]" role="img" aria-label={`${taken} of ${slots} Genesis numbers taken`}>
              {Array.from({ length: slots }, (_, i) => <i key={i} className={cn('aspect-square rounded-full', i < taken ? 'chrome shadow-[0_2px_5px_-1px_rgba(10,22,70,.6)]' : i === taken ? 'pulse-dot bg-up' : 'bg-ink/[.09]')} />)}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between"><p className="lab">Latest people</p><Link to="/people" className="press flex items-center gap-1.5 text-[15px] font-bold hover:opacity-60">Everyone<ArrowRight className="size-4" /></Link></div>
            {list.length > 0 ? (
              <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                {list.slice(0, 6).map(p => (
                  <li key={p.slug}>
                    <Link to={`/p/${p.slug}`} className="press raised lift flex items-center gap-3 rounded-[24px] p-3">
                      <Avatar src={p.media[p.coinImage]?.url} name={p.displayName} size={52} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-extrabold tracking-[-0.01em]">{p.displayName}</span><span className="block text-[13.5px] font-bold text-ink/70">${p.ticker}{p.coin?.preview ? ' · preview' : ''}</span></span>
                      {p.number <= slots && <span className="num-badge">#{pad3(p.number)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="sunk mt-5 flex min-h-[190px] flex-col items-center justify-center gap-4 rounded-[28px] p-6 text-center">
                <p className="max-w-xs text-[16px] font-semibold">{people.isLoading ? 'Loading' : 'No one is live yet. A launch shows up here the moment it confirms on Solana.'}</p>
                <Link to="/tokenize" className="press btn min-h-12 px-6 text-[15px]">Be number 001<ArrowRight className="size-4" /></Link>
              </div>
            )}
            {events.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {events.slice(0, 4).map(e => <li key={e.id} className="chip"><i className="size-1.5 rounded-full bg-up" />{e.type === 'launch' ? `${e.name} launched $${e.ticker}` : e.type === 'invite_accepted' ? `${e.name} accepted an invite` : `${e.name} joined`}<span className="text-ink/65">{ago(e.at)}</span></li>)}
              </ul>
            )}
          </div>
        </div>
        </div>
      </Reveal>
    </section>
  );
}

const SHELF = [
  { title: 'Portrait', line: 'A clean studio portrait from one photo.' },
  { title: '3D double', line: 'A textured model you can spin, built from your full-body shot.' },
  { title: 'Cartoon', line: 'A stylized character of you.' },
  { title: 'Coin', line: 'Your own coin on Solana, created by your wallet on pump.fun.' },
];

function Shelf() {
  return (
    <section className="page mt-28 sm:mt-44">
      <Reveal><SectionHead label="What one scan makes" title={<>One scan.<br />Four of you.</>}>Two photos in. A portrait, a cartoon, a 3D double and a coin out. Every image is made from your own photos, after you say yes.</SectionHead></Reveal>
      <div className="no-scrollbar -mx-4 mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-10 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 lg:gap-5">
        {SHELF.map((s, i) => (
          <Reveal key={s.title} delay={i * 90} className={cn('w-[78vw] shrink-0 snap-center sm:w-auto', i % 2 === 1 && 'lg:translate-y-10')}>
            <Liquid tilt={7} className="group rounded-[36px] p-2.5">
              <div className="mirror relative aspect-[4/5] overflow-hidden rounded-[27px]">
                <img src={`/brand/sheet-${i + 1}.jpg`} alt="" loading="lazy" decoding="async" className="size-full object-cover transition-transform duration-[1.2s] ease-[cubic-bezier(.2,.8,.2,1)] group-hover:scale-[1.06]" />
                <SampleTag className="absolute left-3 top-3">Sample · AI-made person</SampleTag>
              </div>
              <div className="px-3 pb-3 pt-4">
                <h3 className="display text-[30px]">{s.title}</h3>
                <p className="mt-2 text-[15.5px] font-medium leading-snug text-ink/80">{s.line}</p>
              </div>
            </Liquid>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

const STEPS = [
  { title: 'Scan', line: 'Open the camera. A live mesh locks onto your face and the shutter fires by itself. Upload works too.' },
  { title: 'Become', line: 'Your portrait, full-body shot and cartoon are generated, then built into a 3D double.' },
  { title: 'Launch', line: 'Name your coin and sign one transaction. pump.fun creates it from your wallet.' },
  { title: 'Earn', line: 'Every trade pays a creator fee. The split is written on-chain and only you can set it.' },
];

function Steps() {
  return (
    <section className="page mt-28 sm:mt-44" id="how">
      <Reveal><SectionHead label="How it works" title="Three minutes, start to coin." /></Reveal>
      <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {STEPS.map((s, i) => (
          <Reveal key={s.title} delay={i * 90}>
            <li className="glass lift flex h-full flex-col rounded-[36px] p-6 sm:p-7">
              <span aria-hidden className="display chrome-text text-[120px] leading-[0.8] sm:text-[148px]">{i + 1}</span>
              <h3 className="display mt-6 text-[32px]">{s.title}</h3>
              <p className="mt-3 text-[16px] font-medium leading-relaxed text-ink/80">{s.line}</p>
            </li>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}

function Fees() {
  const { status } = useSession(); const treasury = useTreasury();
  const [mode, setMode] = useState<'self' | 'split' | 'cashback'>('self'); const [inviter, setInviter] = useState<number>(1000);
  const platform = status?.platform.wallet ? status.platform.bps : 0;
  const shares = feeShares(mode, inviter, platform, true);
  return (
    <section className="page mt-28 sm:mt-44" id="fees">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,.95fr)_minmax(0,1.05fr)] lg:gap-16">
        <Reveal>
          <SectionHead label="Fee routing" title={<>Your coin.<br />Your fees.</>}>
            pump.fun pays a creator fee on trades of your coin. You launch from your own wallet, so that fee is yours by default. Flip a switch to share it or hand it back to traders.
          </SectionHead>
          <ul className="mt-8 grid gap-4 text-[16.5px] font-semibold">
            <li className="flex gap-3.5"><ShieldCheck className="mt-0.5 size-[22px] shrink-0" />The split lives in pump.fun's fee sharing program, not in our database.</li>
            <li className="flex gap-3.5"><Wallet className="mt-0.5 size-[22px] shrink-0" />PeoplePad never holds your fees or your keys.</li>
            <li className="flex gap-3.5"><Fingerprint className="mt-0.5 size-[22px] shrink-0" />Only the wallet that created the coin can set it.</li>
          </ul>
        </Reveal>
        <Reveal delay={120}>
          <Liquid tilt={3} className="rounded-[40px] p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[17px] font-extrabold tracking-[-0.01em]">Where do the fees go?</p>
              <Seg label="Where creator fees go" value={mode} onChange={setMode} options={[{ id: 'self', label: 'Keep them' }, { id: 'split', label: 'Share' }, { id: 'cashback', label: 'Cashback' }]} />
            </div>
            <FeeFlow shares={shares} className="mt-7" />
            <div className={cn('grid transition-[grid-template-rows,opacity] duration-500', mode === 'split' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
              <div className="overflow-hidden">
                <label className="mt-6 flex items-center justify-between"><span>Share with whoever invited you</span><span className="tnum text-[17px] font-extrabold">{pct(inviter)}</span></label>
                <input type="range" min={0} max={MAX_LAUNCHER_BPS} step={100} value={inviter} onChange={e => setInviter(Number(e.target.value))} tabIndex={mode === 'split' ? 0 : -1} className="mt-3 w-full !rounded-full !p-0 accent-[#06070A]" aria-label="Inviter share" />
                <p className="mt-2 text-[14px] font-medium text-ink/75">Capped at {pct(MAX_LAUNCHER_BPS)}. The invited person sets it, never the inviter.</p>
              </div>
            </div>
            <p className="rule mt-6 pt-5 text-[14.5px] font-medium leading-relaxed text-ink/75">
              {mode === 'cashback' ? 'Cashback is a pump.fun launch setting. It is chosen when the coin is created and cannot be changed later.' : 'Shares are of the creator fee pump.fun collects for your coin. pump.fun sets that fee and it changes with market cap.'}
            </p>
            {status?.platform.wallet && (
              <div className="sunk mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-4 py-3.5">
                <span><span className="block text-[13px] font-bold text-ink/75">PeoplePad treasury, read from Solana</span><span className="tnum text-[17px] font-extrabold">{treasury.data?.sol !== null && treasury.data?.sol !== undefined ? `${treasury.data.sol.toLocaleString('en-US', { maximumFractionDigits: 3 })} SOL` : status.preview ? 'Not read in preview' : 'Reading'}</span></span>
                <CopyChip value={status.platform.wallet} label="Treasury address">{shortAddress(status.platform.wallet, 5)}</CopyChip>
              </div>
            )}
          </Liquid>
        </Reveal>
      </div>
    </section>
  );
}

const RULES = [
  { icon: ScanFace, title: 'You start your own scan', line: 'A profile begins with a live camera or your own upload, from your own account.' },
  { icon: AtSign, title: 'Invites carry nothing', line: 'Inviting someone sends a link. No face, no model and no coin exist until they sign in with X and agree.' },
  { icon: Undo2, title: 'You can leave', line: 'Withdraw removes your page, photos and 3D double from PeoplePad. A coin already on Solana stays on Solana.' },
];

function Consent() {
  return (
    <section className="page mt-28 sm:mt-44" id="rules">
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)] lg:gap-16">
        <Reveal className="lg:sticky lg:top-32">
          <p className="lab">The one rule</p>
          <h2 className="display mt-5 text-[15vw] leading-[0.88] sm:text-[104px] lg:text-[136px]">The mirror<br />asks <span className="chrome-text">first.</span></h2>
          <p className="mt-8 max-w-xl text-[19px] font-medium leading-relaxed text-ink/80 sm:text-[22px]">Every story about the future ends with someone else owning your face. This one starts the other way round. Your likeness becomes an asset, and you are the only one who can issue it.</p>
        </Reveal>
        <ul className="grid gap-4">
          <Reveal>
            <Liquid tilt={5} className="rounded-[40px] p-2.5">
              <div className="relative aspect-[5/4] overflow-hidden rounded-[31px] sm:aspect-[16/10]">
                <img src="/brand/half.jpg" alt="" loading="lazy" decoding="async" className="size-full object-cover object-[50%_30%]" />
                <SampleTag className="absolute left-3 top-3">Illustration · AI-made person</SampleTag>
              </div>
            </Liquid>
          </Reveal>
          {RULES.map((r, i) => (
            <Reveal key={r.title} delay={i * 100}>
              <li className="glass lift flex gap-4 rounded-[30px] p-5 sm:p-6">
                <span className="orb size-12"><r.icon className="size-[22px]" /></span>
                <span><span className="block text-[19px] font-extrabold tracking-[-0.015em]">{r.title}</span><span className="mt-1.5 block text-[16px] font-medium leading-relaxed text-ink/80">{r.line}</span></span>
              </li>
            </Reveal>
          ))}
          <Reveal delay={320}><Link to="/invite" className="press btn min-h-14 w-full px-6 text-[16px] sm:w-auto">Invite someone you know<ArrowRight className="size-4" /></Link></Reveal>
        </ul>
      </div>
    </section>
  );
}

const SOON = [
  { icon: Radio, title: 'Go live', line: 'Stream from your page. Holders watch, tip and trade in one place.' },
  { icon: BadgeCheck, title: 'Human bonus', line: 'Extra rewards for creators who prove there is a real person behind the coin.' },
  { icon: FileBadge, title: 'Identity and docs', line: 'Prove you are you once, then reuse it for sign-ins and agreements.' },
  { icon: Banknote, title: 'Salary streams', line: 'Get paid by the second in SOL or in your own coin.' },
  { icon: AtSign, title: 'Fees to an X handle', line: 'Route fees to someone before they have a wallet. They claim by signing in with X.' },
  { icon: Target, title: 'Missions', line: 'Holders fund a goal. You deliver it on camera.' },
  { icon: Briefcase, title: 'Brand deals', line: 'License your 3D double on your terms, paid on-chain.' },
  { icon: Sparkles, title: 'Sponsored launches', line: 'The treasury covers the launch cost for selected humans.' },
];

function Soon() {
  return (
    <section className="page mt-28 sm:mt-44" id="soon">
      <Reveal><SectionHead label="Coming next" title="What unlocks next.">None of this is live yet. It is the order we are building in.</SectionHead></Reveal>
      <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        {SOON.map((s, i) => (
          <Reveal key={s.title} delay={(i % 4) * 80}>
            <li className="group glass lift locked flex h-full flex-col rounded-[32px] p-6">
              <div className="flex items-center justify-between">
                <span className="orb size-12"><s.icon className="size-[22px]" /></span>
                <span className="chip"><Lock className="lock-swing size-3.5" />Locked</span>
              </div>
              <h3 className="display mt-8 text-[26px]">{s.title}</h3>
              <p className="mt-2.5 text-[15.5px] font-medium leading-relaxed text-ink/80">{s.line}</p>
            </li>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <Proof />
      <Shelf />
      <Steps />
      <Fees />
      <Consent />
      <Soon />
    </>
  );
}

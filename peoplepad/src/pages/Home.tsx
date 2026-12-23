import { Suspense, lazy, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, AtSign, BadgeCheck, Banknote, Briefcase, Check, FileBadge, Fingerprint, HandCoins, Lock, Radio, ScanFace, Send, ShieldCheck, Sparkles, Target, Undo2, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { useActivity, usePeople, useTreasury } from '@/lib/queries';
import { ago, pad3, shortAddress } from '@/lib/format';
import { MAX_LAUNCHER_BPS, pct, tickerOf } from '@shared/types';
import { PointCloud } from '@/three/PointCloud';
import { Reveal } from '@/three/Reveal';
import { FeeFlow, feeShares } from '@/components/FeeFlow';
import { Avatar, CopyChip, Liquid, SampleTag, SectionHead, Seg } from '@/components/ui';
import { cn } from '@/lib/utils';

const HalfHuman = lazy(() => import('@/three/HalfHuman').then(m => ({ default: m.HalfHuman })));
const HERO_FALLBACK = <div className="absolute inset-0"><PointCloud src="/models/human.json" mode="swirl" size={1.7} speed={0.5} /></div>;

export const NAME_KEY = 'peoplepad.name';

function Hero() {
  const navigate = useNavigate(); const { status, me } = useSession();
  const [name, setName] = useState<string>(() => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const ticker = useMemo(() => tickerOf(name), [name]);
  const next = (status?.genesis.taken ?? 0) + 1; const open = next <= (status?.genesis.slots ?? 100);
  const keep = 10_000 - (status?.platform.wallet ? status.platform.bps : 0);
  const submit = (e: FormEvent) => { e.preventDefault(); try { sessionStorage.setItem(NAME_KEY, name.trim()); } catch { /* ignore */ } navigate('/tokenize'); };
  const mine = me?.person;

  return (
    <section className="page relative pt-8 sm:pt-12 lg:pt-8">
      <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)] lg:gap-14">
        <div className="relative z-10">
          <p className="enter lab"><span className="text-ink/45">PP/01</span>The human launchpad · Solana</p>
          <h1 className="display-wide mt-6 text-[12.4vw] leading-[0.88] sm:text-[88px] lg:text-[104px] 2xl:text-[124px]" style={{ perspective: 800 }}>
            {['Tokenize', 'yourself.'].map((w, i) => <span key={w} className="word-in block" style={{ '--delay': `${120 + i * 110}ms` } as CSSProperties}>{i === 1 ? <>yourself<span className="text-up">.</span></> : w}</span>)}
          </h1>
          <p className="enter mt-7 max-w-xl text-[19px] font-medium leading-relaxed text-ink/70 sm:text-[22px]" style={{ '--delay': '380ms' } as CSSProperties}>
            Scan your face. Get a 3D double, a cartoon of you and your own coin on Solana. Your wallet launches it, so the creator fees are yours.
          </p>

          {mine ? (
            <div className="enter mt-9 flex flex-wrap items-center gap-3" style={{ '--delay': '480ms' } as CSSProperties}>
              <Link to={mine.state === 'live' && mine.slug ? `/p/${mine.slug}` : '/tokenize'} className="press cta-hero min-h-[68px] py-2 pl-2 pr-7 text-[18px]">
                <span className="orb size-[52px]"><ScanFace className="size-6" /></span>{mine.state === 'live' ? 'Open my page' : 'Continue my scan'}<ArrowRight className="size-5 opacity-70" />
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="enter mt-9 max-w-xl" style={{ '--delay': '480ms' } as CSSProperties}>
              <Liquid className="flex flex-col gap-2 rounded-[30px] p-2 sm:flex-row sm:items-center sm:rounded-full">
                <label className="relative flex min-w-0 flex-1 items-center">
                  <span className="sr-only">Your name</span>
                  <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Your name" autoComplete="name" className="!h-[60px] w-full !rounded-full !border-0 !bg-transparent !pl-5 !pr-28 !text-[18px] !font-bold !shadow-none" />
                  <span aria-live="polite" className="num-badge pointer-events-none absolute right-2 !px-3 !py-2 !text-[13px]">${ticker}</span>
                </label>
                <button type="submit" className="press cta-hero min-h-[60px] justify-center py-1.5 pl-1.5 pr-6 text-[17px]">
                  <span className="orb size-12"><ScanFace className="size-5" /></span>Scan me<ArrowRight className="size-4 opacity-70" />
                </button>
              </Liquid>
              <p className="mt-3 pl-2 text-[14px] font-medium text-ink/50">Free to start. About 3 minutes. You sign one transaction at the end.</p>
            </form>
          )}

          <ul className="enter mt-8 flex flex-wrap gap-x-6 gap-y-2.5 text-[14.5px] font-bold text-ink/75" style={{ '--delay': '580ms' } as CSSProperties}>
            {['Only you can tokenize you', `You keep ${pct(keep)} of creator fees`, 'Launches on pump.fun'].map(t => <li key={t} className="flex items-center gap-2"><Check className="size-4 text-up" strokeWidth={3} />{t}</li>)}
          </ul>
        </div>

        {/* The mirror: a 3D person, half scanned mesh and half live glyphs, standing behind a pane of liquid glass. */}
        <div className="enter relative mx-auto w-full max-w-[560px] lg:max-w-none" style={{ '--delay': '200ms' } as CSSProperties}>
          <div className="fog -left-10 top-10 size-72" aria-hidden /><div className="fog -right-6 bottom-0 size-80 opacity-80" aria-hidden />
          <Liquid tilt={5} className="relative aspect-[4/5] rounded-[44px] p-2.5 sm:aspect-[5/6] lg:aspect-auto lg:h-[min(780px,calc(100dvh-170px))] lg:min-h-[560px]">
            <div className="mirror crop relative size-full overflow-hidden rounded-[34px]">
              <i /><i /><i /><i />
              <div className="scan-grid absolute inset-0" aria-hidden />
              <div className="mirror-floor absolute inset-x-[18%] bottom-[4%] h-10" aria-hidden />
              <Suspense fallback={HERO_FALLBACK}><HalfHuman src="/models/human-v1.glb" fallback={HERO_FALLBACK} camera={[0, 0.02, 4.5]} /></Suspense>
              <div className="sweep-line" aria-hidden />
              <div className="pointer-events-none absolute inset-x-5 top-5 flex items-start justify-between">
                <span className="chip"><i className="pulse-dot size-1.5 rounded-full bg-up" />Scanning</span>
                <SampleTag>Sample model</SampleTag>
              </div>
              <p className="pointer-events-none absolute bottom-6 right-7 font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-ink/40">Drag to turn</p>
            </div>
          </Liquid>
          <Liquid className="float-y absolute -left-3 top-[16%] hidden items-center gap-3 rounded-full py-2 pl-2 pr-5 sm:flex lg:-left-10">
            <span className="flex size-11 items-center justify-center rounded-full bg-ink font-display text-[15px] font-extrabold text-white">$</span>
            <span><span className="block font-mono text-[15px] font-extrabold leading-tight">${ticker}</span><span className="block text-[12px] font-semibold text-ink/50">your coin</span></span>
          </Liquid>
          <Liquid className="float-y absolute -right-2 top-[44%] hidden w-[190px] rounded-[22px] p-3.5 sm:block lg:-right-8" style={{ animationDelay: '-2.5s' }}>
            <p className="spec !text-[10.5px]">Creator fees</p>
            <div className="track live mt-2.5"><span style={{ width: `${keep / 100}%` }} /></div>
            <p className="mt-2 flex items-baseline justify-between"><span className="text-[12.5px] font-semibold text-ink/55">to your wallet</span><span className="tnum font-mono text-[17px] font-extrabold">{pct(keep)}</span></p>
          </Liquid>
          {open && (
            <Liquid className="float-y absolute -bottom-4 left-[8%] flex items-center gap-3 rounded-full py-2 pl-2 pr-5" style={{ animationDelay: '-4.2s' }}>
              <span className="num-badge !px-3 !py-2.5 !text-[13px]">#{pad3(next)}</span>
              <span><span className="block text-[14px] font-extrabold leading-tight">Next Genesis number</span><span className="block text-[12px] font-semibold text-ink/50">{status ? `${status.genesis.slots - status.genesis.taken} of ${status.genesis.slots} open` : 'First 100 humans'}</span></span>
            </Liquid>
          )}
        </div>
      </div>
    </section>
  );
}

/** Real launches only. With nobody live yet it says so, and shows the open Genesis slots. */
function Proof() {
  const { status } = useSession(); const people = usePeople(12); const activity = useActivity();
  const slots = status?.genesis.slots ?? 100; const taken = status?.genesis.taken ?? 0; const list = people.data ?? []; const events = activity.data ?? [];
  return (
    <section className="page mt-20 sm:mt-28">
      <Reveal>
        <div className="glass grid gap-8 rounded-[32px] p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12">
          <div>
            <p className="lab"><i className="pulse-dot -ml-0.5 size-1.5 rounded-full bg-up" />Genesis 100 · live count</p>
            <p className="display mt-4 text-[44px] sm:text-[56px]"><span className="tnum">{taken}</span><span className="text-ink/30"> / {slots}</span></p>
            <p className="mt-3 max-w-md text-[16px] font-medium leading-relaxed text-ink/60">The first {slots} people to launch get a Genesis number on their page for good. {taken === 0 ? 'Nobody has launched yet. Number 001 is open.' : `${slots - taken} numbers are still open.`}</p>
            <div className="mt-6 grid grid-cols-[repeat(20,minmax(0,1fr))] gap-1" role="img" aria-label={`${taken} of ${slots} Genesis numbers taken`}>
              {Array.from({ length: slots }, (_, i) => <i key={i} className={cn('aspect-square rounded-[3px]', i < taken ? 'bg-up shadow-[0_0_0_1px_rgba(18,161,80,.35)]' : i === taken ? 'pulse-dot bg-ink' : 'bg-ink/10')} />)}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center justify-between"><p className="lab">Latest</p><Link to="/people" className="flex items-center gap-1.5 text-[14px] font-bold hover:underline">All people<ArrowRight className="size-4" /></Link></div>
            {list.length > 0 ? (
              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {list.slice(0, 6).map(p => (
                  <li key={p.slug}>
                    <Link to={`/p/${p.slug}`} className="press raised lift flex items-center gap-3 rounded-[20px] p-2.5">
                      <Avatar src={p.media[p.coinImage]?.url} name={p.displayName} size={48} />
                      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-extrabold">{p.displayName}</span><span className="block font-mono text-[12.5px] font-bold text-ink/50">${p.ticker}{p.coin?.preview ? ' · preview' : ''}</span></span>
                      {p.number <= slots && <span className="num-badge">#{pad3(p.number)}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="sunk mt-4 flex min-h-[168px] flex-col items-center justify-center gap-3 rounded-[22px] p-6 text-center">
                <p className="max-w-xs text-[15px] font-semibold text-ink/55">{people.isLoading ? 'Loading' : 'No one is live yet. Launches appear here the moment they confirm on Solana.'}</p>
                <Link to="/tokenize" className="press btn min-h-11 px-5 text-[14px]">Be number 001<ArrowRight className="size-4" /></Link>
              </div>
            )}
            {events.length > 0 && (
              <ul className="mt-4 flex flex-wrap gap-2">
                {events.slice(0, 4).map(e => <li key={e.id} className="chip normal-case"><i className="size-1.5 rounded-full bg-up" />{e.type === 'launch' ? `${e.name} launched $${e.ticker}` : e.type === 'invite_accepted' ? `${e.name} accepted an invite` : `${e.name} joined`}<span className="text-ink/45">{ago(e.at)}</span></li>)}
              </ul>
            )}
          </div>
        </div>
      </Reveal>
    </section>
  );
}

const SHELF = [
  { title: 'Face', line: 'A clean studio portrait from one photo.' },
  { title: '3D double', line: 'A textured model you can spin, built from your full-body shot.' },
  { title: 'Cartoon', line: 'A stylized character of you.' },
  { title: 'Coin', line: 'Your own coin on Solana, created by your wallet on pump.fun.' },
];
function Shelf() {
  return (
    <section className="page mt-24 sm:mt-36">
      <Reveal><SectionHead code="PP/02" label="What one scan makes" title={<>One scan.<br />Four of you.</>}>Two photos in. A portrait, a cartoon, a 3D double and a coin out. Every image is made from your own photos, after you say yes.</SectionHead></Reveal>
      <Reveal delay={120}>
        <div className="raised relative mt-10 overflow-hidden rounded-[36px]">
          <img src="/brand/sheet.jpg" alt="A sample person shown four ways: photo portrait, wireframe 3D bust, cartoon bust and a glass coin" width={1345} height={896} loading="lazy" decoding="async" className="hidden aspect-[1345/760] w-full object-cover object-[50%_62%] md:block" />
          <div className="no-scrollbar flex snap-x snap-mandatory gap-0 overflow-x-auto md:hidden">
            {SHELF.map((s, i) => <img key={s.title} src={`/brand/sheet-${i + 1}.jpg`} alt={`Sample: ${s.title}`} loading="lazy" decoding="async" className="aspect-[340/490] w-[72%] shrink-0 snap-center object-cover" />)}
          </div>
          <SampleTag className="absolute left-4 top-4">Sample · AI-generated person</SampleTag>
          <ol className="grid border-t border-ink/10 sm:grid-cols-2 md:grid-cols-4">
            {SHELF.map((s, i) => (
              <li key={s.title} className="border-ink/10 p-5 sm:p-6 md:border-l md:first:border-l-0">
                <p className="flex items-center gap-2.5"><span className="num-badge">0{i + 1}</span><span className="display text-[22px]">{s.title}</span></p>
                <p className="mt-2.5 text-[14.5px] font-medium leading-relaxed text-ink/60">{s.line}</p>
              </li>
            ))}
          </ol>
        </div>
      </Reveal>
    </section>
  );
}

const STEPS = [
  { n: '01', title: 'Scan', line: 'Open the camera. Green triangles lock onto your face and the shutter fires by itself. Upload works too.', cloud: '/models/human.json', mode: 'scan' as const },
  { n: '02', title: 'Become', line: 'Your portrait, full-body shot and cartoon are generated, then built into a 3D double.', cloud: '/models/human.json', mode: 'assemble' as const },
  { n: '03', title: 'Launch', line: 'Name your coin and sign one transaction. pump.fun creates it from your wallet.', icon: Wallet },
  { n: '04', title: 'Earn', line: 'Every trade pays a creator fee. The split is written on-chain and only you can set it.', icon: HandCoins },
];
function Steps() {
  return (
    <section className="page mt-24 sm:mt-36">
      <Reveal><SectionHead code="PP/03" label="How it works" title="Three minutes, start to coin." /></Reveal>
      <ol className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map((s, i) => (
          <Reveal key={s.n} delay={i * 90}>
            <li className="glass lift group flex h-full flex-col overflow-hidden rounded-[30px] p-2">
              <div className="mirror crop relative h-[230px] overflow-hidden rounded-[23px]">
                <i /><i /><i /><i />
                <div className="scan-grid absolute inset-0" aria-hidden />
                {s.cloud ? <PointCloud src={s.cloud} mode={s.mode} size={1.5} speed={0.55} /> : s.icon && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    {s.n === '03' ? (
                      <div className="raised w-[78%] rounded-[20px] p-3.5 transition-transform duration-500 group-hover:-translate-y-1">
                        <p className="spec !text-[10px]">Approve in wallet</p>
                        <p className="mt-2 font-mono text-[13px] font-extrabold">Create coin · pump.fun</p>
                        <div className="mt-3 flex gap-2"><span className="sunk flex-1 rounded-full py-2 text-center text-[12px] font-bold text-ink/50">Cancel</span><span className="flex-1 rounded-full bg-ink py-2 text-center text-[12px] font-bold text-white">Approve</span></div>
                      </div>
                    ) : (
                      <div className="w-[78%]">
                        {[92, 64, 78].map((w, k) => <div key={k} className="track live mb-2.5 !h-3"><span className="bar-grow" style={{ width: `${w}%`, '--delay': `${k * 160}ms` } as CSSProperties} /></div>)}
                        <p className="mt-3 flex items-center justify-center gap-2 font-mono text-[12px] font-extrabold uppercase tracking-[0.1em] text-up"><s.icon className="size-4" />Fees to your wallet</p>
                      </div>
                    )}
                  </div>
                )}
                <span className="num-badge absolute left-4 top-4">{s.n}</span>
              </div>
              <div className="p-4 pb-5">
                <h3 className="display text-[28px]">{s.title}</h3>
                <p className="mt-2 text-[15px] font-medium leading-relaxed text-ink/60">{s.line}</p>
              </div>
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
    <section className="page mt-24 sm:mt-36" id="fees">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:gap-14">
        <Reveal>
          <SectionHead code="PP/04" label="Fee routing" title={<>Your coin.<br />Your fees.</>}>
            pump.fun pays a creator fee on trades of your coin. You launch from your own wallet, so that fee is yours by default. Flip a switch to share it or hand it back to traders.
          </SectionHead>
          <ul className="mt-7 grid gap-3 text-[15px] font-semibold text-ink/75">
            <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-up" />The split lives in pump.fun's fee sharing program, not in our database.</li>
            <li className="flex gap-3"><Wallet className="mt-0.5 size-5 shrink-0 text-up" />PeoplePad never holds your fees or your keys.</li>
            <li className="flex gap-3"><Fingerprint className="mt-0.5 size-5 shrink-0 text-up" />Only the wallet that created the coin can set it.</li>
          </ul>
        </Reveal>
        <Reveal delay={120}>
          <Liquid className="rounded-[32px] p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="lab">Try it</p>
              <Seg label="Where creator fees go" value={mode} onChange={setMode} options={[{ id: 'self', label: 'Keep them' }, { id: 'split', label: 'Share' }, { id: 'cashback', label: 'Cashback' }]} />
            </div>
            <FeeFlow shares={shares} className="mt-6" />
            <div className={cn('grid transition-[grid-template-rows,opacity] duration-500', mode === 'split' ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
              <div className="overflow-hidden">
                <label className="mt-6 flex items-center justify-between text-[14px]"><span>Share with whoever invited you</span><span className="tnum font-mono font-extrabold">{pct(inviter)}</span></label>
                <input type="range" min={0} max={MAX_LAUNCHER_BPS} step={100} value={inviter} onChange={e => setInviter(Number(e.target.value))} tabIndex={mode === 'split' ? 0 : -1} className="mt-3 w-full !rounded-full !p-0 accent-[#0C0D10]" aria-label="Inviter share" />
                <p className="mt-2 text-[13px] font-medium text-ink/50">Capped at {pct(MAX_LAUNCHER_BPS)}. The invited person sets it, never the inviter.</p>
              </div>
            </div>
            <p className="rule mt-6 pt-5 text-[13.5px] font-medium leading-relaxed text-ink/55">
              {mode === 'cashback' ? 'Cashback is a pump.fun launch setting. It is chosen when the coin is created and cannot be changed later.' : 'Shares are of the creator fee pump.fun collects for your coin. pump.fun sets that fee and it changes with market cap.'}
            </p>
            {status?.platform.wallet && (
              <div className="sunk mt-5 flex flex-wrap items-center justify-between gap-3 rounded-[18px] px-4 py-3">
                <span><span className="spec block !text-[10.5px]">PeoplePad treasury · on-chain</span><span className="tnum font-mono text-[15px] font-extrabold">{treasury.data?.sol !== null && treasury.data?.sol !== undefined ? `${treasury.data.sol.toLocaleString('en-US', { maximumFractionDigits: 3 })} SOL` : status.preview ? 'Not read in preview' : 'Reading'}</span></span>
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
function Mirror() {
  return (
    <section className="page mt-24 sm:mt-36" id="rules">
      <Reveal>
        <div className="smoke relative overflow-hidden rounded-[40px]">
          <div className="grid-smoke absolute inset-0 opacity-60" aria-hidden />
          <div className="relative grid items-stretch lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
            <div className="p-7 sm:p-12 lg:p-14">
              <p className="lab !text-white/70 before:!bg-white before:!shadow-none"><span className="text-white/40">PP/05</span>The rule</p>
              <h2 className="editorial-title mt-5 text-white">The mirror<br />asks first.</h2>
              <p className="mt-6 max-w-xl text-[18px] font-medium leading-relaxed text-white/65">Every story about the future ends with someone else owning your face. This one starts the other way round. Your likeness becomes an asset, and you are the only one who can issue it.</p>
              <ul className="mt-9 grid gap-5">
                {RULES.map(r => (
                  <li key={r.title} className="flex gap-4">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.18)]"><r.icon className="size-5" /></span>
                    <span><span className="block text-[17px] font-extrabold">{r.title}</span><span className="mt-1 block max-w-md text-[15px] font-medium leading-relaxed text-white/55">{r.line}</span></span>
                  </li>
                ))}
              </ul>
              <Link to="/invite" className="press pill-smoke mt-9"><span className="orb text-ink"><Send className="size-4" /></span>Invite someone the right way</Link>
            </div>
            <div className="relative min-h-[340px] overflow-hidden lg:min-h-0">
              <img src="/brand/mirror.jpg" alt="A black glass slab showing a human bust made of green dots over a rising candle chart" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_45%] [mask-image:linear-gradient(180deg,transparent,#000_22%)] lg:[mask-image:linear-gradient(90deg,transparent,#000_34%)]" />
              <span className="chip-dark absolute bottom-5 right-5 !text-[10.5px]">Illustration</span>
            </div>
          </div>
        </div>
      </Reveal>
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
    <section className="page mt-24 sm:mt-36">
      <Reveal><SectionHead code="PP/06" label="Locked" title="What unlocks next.">None of this is live yet. It is the order we are building in.</SectionHead></Reveal>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {SOON.map((s, i) => (
          <Reveal key={s.title} delay={(i % 4) * 70}>
            <li className="steel locked group h-full rounded-[26px] p-5">
              <div className="flex items-center justify-between">
                <span className="flex size-11 items-center justify-center rounded-full bg-white/70 shadow-[inset_0_1px_0_#fff,0_0_0_1px_rgba(12,13,16,.08)]"><s.icon className="size-5 text-ink/70" /></span>
                <span className="chip !text-[10.5px] text-ink/60"><Lock className="lock-swing size-3" />Soon</span>
              </div>
              <h3 className="display mt-5 text-[22px] text-ink/85">{s.title}</h3>
              <p className="mt-2 text-[14.5px] font-medium leading-relaxed text-ink/55">{s.line}</p>
            </li>
          </Reveal>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  return <><Hero /><Proof /><Shelf /><Steps /><Fees /><Mirror /><Soon /></>;
}

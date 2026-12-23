import { useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, AtSign, BadgeCheck, Banknote, Briefcase, Check, FileBadge, Lock, Radio, ScanFace, Sparkles, Target } from 'lucide-react';
import { MAX_LAUNCHER_BPS, cleanHandle, pct, tickerOf, validHandle } from '@shared/types';
import { usePeople } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { asset } from '@/lib/asset';
import { cn } from '@/lib/utils';
import { Board } from '@/components/Board';
import { FeeFlow, feeShares } from '@/components/FeeFlow';
import { photoOf, signed } from '@/components/PersonCard';
import { Seg } from '@/components/ui';

export const NAME_KEY = 'peoplepad.name';

/** Where each photo sits around the headline on wide screens: [side, offset from that side, top, width, tilt]. */
const SPOTS: ['l' | 'r', number, number, number, number][] = [
  ['l', 0, 7, 196, -5], ['r', 0.5, 5, 188, 5], ['l', 15.5, 47, 150, 4], ['r', 15, 43, 158, -4], ['l', 1.5, 60, 132, -3], ['r', 0, 63, 138, 3],
];
/** Stand-in photos for the headline while fewer than six real people are live. They carry no name and no coin. */
const EXAMPLES = ['01', '10', '09', '14', '11', '02'].map(n => ({ src: asset(`people/${n}.jpg`) }));
interface Face { src: string; to?: string; ticker?: string; change?: number | null }

function FaceCard({ face, className, style }: { face: Face; className?: string; style?: CSSProperties }) {
  const inner = (
    <>
      <img src={face.src} alt="" decoding="async" className="absolute inset-0 size-full object-cover" />
      {face.ticker && <span className="on-photo absolute bottom-2 left-2">${face.ticker}{face.change !== null && face.change !== undefined && <span className={face.change >= 0 ? 'text-up' : 'text-down'}>{signed(face.change)}</span>}</span>}
    </>
  );
  const box = cn('relative block aspect-[4/5] overflow-hidden rounded-[22px] bg-mist shadow-pop', className);
  return face.to ? <Link to={face.to} className={box} style={style}>{inner}</Link> : <div className={box} style={style}>{inner}</div>;
}

function Hero() {
  const navigate = useNavigate(); const { status, me } = useSession(); const board = usePeople(60);
  const [name, setName] = useState<string>(() => { try { return sessionStorage.getItem(NAME_KEY) ?? ''; } catch { return ''; } });
  const ticker = tickerOf(name);
  const faces = useMemo<Face[]>(() => {
    const live = (board.data?.people ?? []).map(p => ({ p, src: photoOf(p), q: board.data?.quotes[p.slug] })).filter(x => x.src);
    if (live.length < 6) return EXAMPLES;
    return live.slice(0, 6).map(x => ({ src: x.src!, to: `/p/${x.p.slug}`, ticker: x.p.ticker, change: x.q?.change24h }));
  }, [board.data]);
  const submit = (e: FormEvent) => { e.preventDefault(); try { sessionStorage.setItem(NAME_KEY, name.trim()); } catch { /* Private mode: the name is typed again on the next screen. */ } navigate('/tokenize'); };
  const live = me?.person?.state === 'live' && me.person.slug;
  const people = status?.people ?? 0;

  return (
    <section className="relative overflow-hidden">
      <div className="page relative">
        {/* Wide screens: faces around the headline. */}
        <div className="pointer-events-none absolute inset-0 hidden xl:block" aria-hidden={faces === EXAMPLES}>
          {faces.map((f, i) => {
            const [side, x, top, width, tilt] = SPOTS[i];
            return (
              <div key={f.src} className={cn('enter pointer-events-auto absolute', (i === 2 || i === 3) && 'hidden min-[1400px]:block')} style={{ [side === 'l' ? 'left' : 'right']: `${x}%`, top: `${top}%`, width, '--delay': `${120 + i * 70}ms` } as CSSProperties}>
                <div className="float-y" style={{ '--delay': `${i * -1.1}s` } as CSSProperties}>
                  <FaceCard face={f} className="transition-transform duration-500 ease-out hover:!rotate-0 hover:scale-[1.04]" style={{ transform: `rotate(${tilt}deg)` }} />
                </div>
              </div>
            );
          })}
        </div>

        <div className="relative mx-auto flex max-w-[660px] flex-col items-center pb-12 pt-10 text-center sm:pt-16 xl:min-h-[620px] xl:justify-center xl:pb-16 xl:pt-10">
          <Link to="/people" className="enter chip !bg-white !py-1.5 shadow-card ring-1 ring-line">
            <i className={cn('size-2 rounded-full', people > 0 ? 'pulse-dot bg-up' : 'bg-signal')} />
            {people > 0 ? `${people} ${people === 1 ? 'person' : 'people'} live${status?.preview ? ' in this preview' : ''}` : 'Genesis #001 is open'}
          </Link>
          <h1 className="enter display mt-5 text-[13.2vw] leading-[0.94] sm:text-[84px] xl:text-[92px]" style={{ '--delay': '60ms' } as CSSProperties}>Put yourself<br />on the market.</h1>
          <p className="enter mt-5 max-w-[520px] text-[17.5px] font-medium leading-snug text-ink/75 sm:text-[20px]" style={{ '--delay': '120ms' } as CSSProperties}>
            Scan your face. Get a 3D you and your own coin on Solana. Creator fees from every trade go to your wallet.
          </p>

          {live ? (
            <Link to={`/p/${me.person!.slug}`} className="enter press cta-hero mt-8 min-h-14 px-7 text-[16.5px]" style={{ '--delay': '180ms' } as CSSProperties}>Open my page<ArrowRight className="size-[18px]" /></Link>
          ) : (
            <form onSubmit={submit} className="enter mt-8 w-full max-w-[540px]" style={{ '--delay': '180ms' } as CSSProperties}>
              <div className="flex items-center gap-1.5 rounded-full border border-line bg-white p-1.5 shadow-pop transition-colors focus-within:border-ink">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mist sm:size-12"><ScanFace className="size-5" /></span>
                <input value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Your name" aria-label="Your name" autoComplete="name" enterKeyHint="go" className="min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !px-2 !py-2 !text-[17px] !shadow-none" />
                {name.trim() && <span className="tnum hidden shrink-0 pr-1 text-[15px] font-bold text-ink/65 sm:block">${ticker}</span>}
                <button type="submit" className="cta-hero min-h-11 shrink-0 px-4 text-[15px] sm:min-h-12 sm:px-5 sm:text-[16px]">Tokenize me<ArrowRight className="size-[18px]" /></button>
              </div>
              <ul className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[14px] font-semibold text-ink/75">
                {['Free to start', 'About 3 minutes', 'Your wallet signs, pump.fun launches'].map(t => <li key={t} className="flex items-center gap-1.5"><Check className="size-4 text-up" strokeWidth={3} />{t}</li>)}
              </ul>
            </form>
          )}
        </div>
      </div>

      {/* Phones and tablets: the same faces as one moving row. */}
      <div className="marquee-mask overflow-hidden pb-2 xl:hidden" aria-hidden={faces === EXAMPLES}>
        <div className="marquee gap-3 px-1.5" style={{ '--marquee': '38s' } as CSSProperties}>
          {[...faces, ...faces].map((f, i) => <FaceCard key={i} face={f} className="w-[132px] shrink-0 !shadow-card sm:w-[168px]" />)}
        </div>
      </div>
      {faces === EXAMPLES && <p className="mt-4 text-center text-[12.5px] font-medium text-ink/65 xl:-mt-6 xl:mb-6">Photos show invented people.</p>}
    </section>
  );
}

function LiveBoard() {
  return (
    <section className="page mt-12 xl:mt-6" id="board">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="editorial-title">On the market</h2>
        <Link to="/people" className="press flex shrink-0 items-center gap-1 pb-1 text-[15px] font-semibold hover:opacity-60">See everyone<ArrowRight className="size-4" /></Link>
      </div>
      <Board limit={10} />
    </section>
  );
}

const SET = [
  { file: 'portrait', title: 'A portrait', line: 'Studio quality, from one phone photo.' },
  { file: 'cartoon', title: 'A character', line: 'A cartoon you, ready for stickers and memes.' },
  { file: 'model', title: 'A 3D double', line: 'Spin it, download it, use it anywhere.' },
  { file: 'coin', title: 'A coin', line: 'Your face, your ticker, live on pump.fun.' },
];
const STEPS = [
  { title: 'Scan your face', line: 'One live photo. It is checked, then kept private to you.' },
  { title: 'Pick a name and a ticker', line: 'Choose which picture goes on the coin and where the fees go.' },
  { title: 'Sign once', line: 'Your own wallet creates the coin on pump.fun. We never hold your keys.' },
];

function WhatYouGet() {
  return (
    <section className="page mt-24 sm:mt-32" id="how">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-14">
        <div>
          <h2 className="editorial-title">One scan.<br />Four of you.</h2>
          <ol className="mt-8 grid gap-6">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4">
                <span className="tnum flex size-8 shrink-0 items-center justify-center rounded-full bg-ink text-[14px] font-bold text-white">{i + 1}</span>
                <span><span className="block text-[17px] font-bold tracking-[-0.01em]">{s.title}</span><span className="mt-1 block text-[15px] font-medium leading-snug text-ink/75">{s.line}</span></span>
              </li>
            ))}
          </ol>
          <Link to="/tokenize" className="press cta-hero mt-9 min-h-12 px-6 text-[15.5px]"><ScanFace className="size-[18px]" />Start my scan</Link>
        </div>
        <div>
          <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
            {SET.map(s => (
              <li key={s.file}>
                <div className="aspect-square overflow-hidden rounded-[20px] bg-mist"><img src={asset(`brand/set-${s.file}.jpg`)} alt="" loading="lazy" decoding="async" className="size-full object-cover" /></div>
                <p className="mt-3 text-[16px] font-bold tracking-[-0.01em]">{s.title}</p>
                <p className="mt-0.5 text-[14.5px] font-medium leading-snug text-ink/75">{s.line}</p>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[12.5px] font-medium text-ink/55">Example set, made from an invented person.</p>
        </div>
      </div>
    </section>
  );
}

function Fees() {
  const { status } = useSession();
  const [mode, setMode] = useState<'self' | 'split' | 'cashback'>('self'); const [inviter, setInviter] = useState<number>(1000);
  const shares = feeShares(mode, inviter, status?.platform.wallet ? status.platform.bps : 0, true);
  return (
    <section className="page mt-24 sm:mt-32" id="fees">
      <div className="grid items-center gap-8 rounded-[28px] bg-mist p-6 sm:p-10 lg:grid-cols-2 lg:gap-14 lg:p-14">
        <div>
          <h2 className="editorial-title">Your coin.<br />Your fees.</h2>
          <p className="mt-4 max-w-md text-[17px] font-medium leading-relaxed text-ink/75">pump.fun pays a creator fee on every trade of your coin. You launch from your own wallet, so the fee is yours. One switch shares it or hands it back to traders.</p>
          <ul className="mt-6 grid gap-2.5 text-[15.5px] font-semibold">
            {['The split is written on pump.fun, not in our database.', 'PeoplePad never holds your fees or your keys.', 'Only the wallet that made the coin can change it.'].map(t => <li key={t} className="flex gap-2.5"><Check className="mt-0.5 size-[18px] shrink-0 text-up" strokeWidth={3} />{t}</li>)}
          </ul>
        </div>
        <div className="rounded-[22px] bg-white p-5 shadow-card sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[16px] font-bold">Where do the fees go?</p>
            <Seg label="Where creator fees go" value={mode} onChange={setMode} options={[{ id: 'self', label: 'To me' }, { id: 'split', label: 'Share' }, { id: 'cashback', label: 'Cashback' }]} />
          </div>
          <FeeFlow shares={shares} className="mt-6" />
          {mode === 'split' && (
            <div className="slide-in mt-5">
              <label className="flex items-center justify-between"><span>Share with whoever invited you</span><span className="tnum text-[16px] font-bold">{pct(inviter)}</span></label>
              <input type="range" min={0} max={MAX_LAUNCHER_BPS} step={100} value={inviter} onChange={e => setInviter(Number(e.target.value))} className="mt-3 w-full !rounded-full !border-0 !p-0 !shadow-none accent-[#0B0B0C]" aria-label="Inviter share" />
              <p className="mt-2 text-[13.5px] font-medium text-ink/65">Capped at {pct(MAX_LAUNCHER_BPS)}. You set it, never the person who invited you.</p>
            </div>
          )}
          <p className="rule mt-5 pt-4 text-[13.5px] font-medium leading-relaxed text-ink/65">
            {mode === 'cashback' ? 'Cashback is a pump.fun launch setting. It is chosen when the coin is created and cannot be changed later.' : 'Shares are of the creator fee pump.fun collects for your coin. pump.fun sets that fee.'}
          </p>
        </div>
      </div>
    </section>
  );
}

function InviteStrip() {
  const navigate = useNavigate(); const [handle, setHandle] = useState<string>(''); const clean = cleanHandle(handle);
  const go = (e: FormEvent) => { e.preventDefault(); navigate(validHandle(clean) ? `/invite?handle=${encodeURIComponent(clean)}` : '/invite'); };
  return (
    <section className="page mt-24 sm:mt-32">
      <div className="grid items-center gap-8 lg:grid-cols-2 lg:gap-14">
        <div>
          <h2 className="editorial-title">Who should be here?</h2>
          <p className="mt-4 max-w-md text-[17px] font-medium leading-relaxed text-ink/75">Send a trader, a streamer or a friend their seat. They get a link, nothing else. No page, picture or coin exists until they sign in with X and say yes.</p>
        </div>
        <form onSubmit={go} className="flex items-center gap-1.5 rounded-full border border-line bg-white p-1.5 shadow-card transition-colors focus-within:border-ink">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mist"><AtSign className="size-5" /></span>
          <input value={handle} onChange={e => setHandle(e.target.value)} maxLength={60} placeholder="their X handle" aria-label="Their X handle" autoCapitalize="none" autoCorrect="off" className="min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !px-2 !py-2 !shadow-none" />
          <button type="submit" className="btn min-h-11 shrink-0 px-5 text-[15px]">Invite<ArrowRight className="size-4" /></button>
        </form>
      </div>
    </section>
  );
}

const SOON = [
  { icon: Radio, title: 'Go live', line: 'Stream from your page. Holders watch, tip and trade in one place.' },
  { icon: AtSign, title: 'Fees to an X handle', line: 'Route fees to someone before they have a wallet.' },
  { icon: BadgeCheck, title: 'Human bonus', line: 'Extra rewards for creators who prove a real person is behind the coin.' },
  { icon: Banknote, title: 'Salary streams', line: 'Get paid by the second, in SOL or in your own coin.' },
  { icon: FileBadge, title: 'Identity and docs', line: 'Prove you are you once, reuse it for sign-ins and agreements.' },
  { icon: Target, title: 'Missions', line: 'Holders fund a goal. You deliver it on camera.' },
  { icon: Briefcase, title: 'Brand deals', line: 'License your 3D double on your terms, paid on-chain.' },
  { icon: Sparkles, title: 'Sponsored launches', line: 'The treasury covers the launch cost for selected people.' },
];

function Soon() {
  return (
    <section className="page mt-24 sm:mt-32" id="soon">
      <h2 className="editorial-title">Coming next</h2>
      <ul className="mt-7 grid gap-x-10 sm:grid-cols-2">
        {SOON.map(s => (
          <li key={s.title} className="flex items-center gap-4 border-t border-line py-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-mist"><s.icon className="size-[18px]" /></span>
            <span className="min-w-0 flex-1"><span className="block text-[16px] font-bold tracking-[-0.01em]">{s.title}</span><span className="block text-[14.5px] font-medium leading-snug text-ink/75">{s.line}</span></span>
            <Lock className="size-4 shrink-0 text-ink/45" aria-label="Not available yet" />
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Home() {
  return (
    <>
      <Hero />
      <LiveBoard />
      <WhatYouGet />
      <Fees />
      <InviteStrip />
      <Soon />
    </>
  );
}

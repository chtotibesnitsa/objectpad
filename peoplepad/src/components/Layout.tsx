import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronDown, LogOut, ScanFace, Send, UserRound, UsersRound, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { shortAddress } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ConnectDialog, XLogo } from './ConnectDialog';
import { Avatar, CopyChip, Mark } from './ui';

const LINKS = [
  { to: '/tokenize', label: 'Tokenize', icon: ScanFace },
  { to: '/people', label: 'People', icon: UsersRound },
  { to: '/invite', label: 'Invite', icon: Send },
  { to: '/docs', label: 'How it works', short: 'Docs', icon: BookOpen },
] as const;

function Account() {
  const session = useSession(); const navigate = useNavigate(); const { me } = session;
  const [open, setOpen] = useState<boolean>(false); const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away); document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  if (!me) return (
    <button type="button" onClick={() => session.openConnect(true)} className="press pill !min-h-11 !pr-4">
      <span className="orb !size-9"><Wallet className="size-4" /></span>Sign in
    </button>
  );
  const name = me.x ? `@${me.x.handle}` : shortAddress(me.wallet);
  const person = me.person; const live = person?.state === 'live' && person.slug;
  const go = (to: string) => { setOpen(false); navigate(to); };
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="press pill !min-h-11 !gap-2 !pr-3">
        <Avatar src={person?.media[person.coinImage]?.url ?? me.x?.avatar} name={person?.displayName || name} size={36} />
        <span className="max-w-[120px] truncate font-mono text-[13px]">{name}</span><ChevronDown className={cn('size-4 text-ink/45 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="slide-in raised absolute right-0 top-[calc(100%+10px)] z-50 w-64 rounded-[22px] p-2">
          <button role="menuitem" type="button" onClick={() => go(live ? `/p/${person.slug}` : '/tokenize')} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><UserRound className="size-4" />{live ? 'My page' : person ? 'Continue tokenizing' : 'Tokenize myself'}</button>
          <button role="menuitem" type="button" onClick={() => go('/invite')} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><Send className="size-4" />Invite someone</button>
          {!me.wallet && <button role="menuitem" type="button" onClick={() => { setOpen(false); session.openConnect(true); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><Wallet className="size-4" />Add a wallet</button>}
          {!me.x && session.status?.providers.x && <button role="menuitem" type="button" onClick={() => { setOpen(false); void session.signInWithX(window.location.pathname); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><XLogo className="size-4" />Link X</button>}
          <div className="rule mx-3 my-1.5" />
          {me.wallet && <p className="px-3 py-1.5 font-mono text-[12px] font-bold text-ink/45">{shortAddress(me.wallet, 6)}</p>}
          <button role="menuitem" type="button" onClick={() => { setOpen(false); void session.signOut(); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold text-ink/65 hover:bg-ink/5"><LogOut className="size-4" />Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { status } = useSession(); const location = useLocation();
  const bare = location.pathname.startsWith('/auth/');
  return (
    <>
      <div className="backdrop" aria-hidden />
      <div className="aurora aurora-a motion-reduce:hidden" aria-hidden /><div className="aurora aurora-b motion-reduce:hidden" aria-hidden />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      {status?.preview && (
        <div className="relative z-40 bg-ink px-4 py-2 text-center font-mono text-[11.5px] font-bold uppercase tracking-[0.08em] text-white/85">
          <span className="mr-2 inline-block size-1.5 rounded-full bg-[#F5B83D] align-middle" />Preview build. Images, 3D and launches are simulated. Nothing here is on-chain.
        </div>
      )}
      {!bare && (
        <header className="sticky top-0 z-40 pt-3">
          <div className="page">
            <nav aria-label="Main" className="glass-nav flex items-center gap-2 rounded-full p-1.5 pl-2 sm:gap-4">
              <Link to="/" aria-label="PeoplePad home" className="press flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3">
                <Mark size={38} /><span className="display text-[21px] tracking-[-0.04em]">PeoplePad</span>
              </Link>
              <div className="sunk mx-auto hidden items-center gap-1 rounded-full p-1 md:flex">
                {LINKS.map(l => (
                  <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('press flex items-center gap-2 rounded-full px-4 py-2.5 text-[14px] font-bold transition-colors', isActive ? 'bg-white text-ink shadow-[0_0_0_1px_rgba(12,13,16,.1),0_8px_16px_-10px_rgba(20,24,40,.5)]' : 'text-ink/55 hover:text-ink')}>
                    <l.icon className="size-4" />{l.label}
                  </NavLink>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2 md:ml-0">
                {status?.coin && <CopyChip value={status.coin.mint} label="Contract address" className="hidden xl:inline-flex"><i className="pulse-dot size-1.5 rounded-full bg-up" />${status.coin.symbol} <span className="text-ink/50">{shortAddress(status.coin.mint)}</span></CopyChip>}
                <Account />
              </div>
            </nav>
          </div>
        </header>
      )}
      <main id="main" className="page-enter relative" key={location.pathname}>{children}</main>
      {!bare && <Footer />}
      {!bare && (
        <nav aria-label="Main, mobile" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden">
          <div className="glass-nav mx-auto flex max-w-md items-stretch justify-between rounded-full p-1.5">
            {LINKS.map(l => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('press flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-bold', isActive ? 'bg-ink text-white' : 'text-ink/55')}>
                <l.icon className="size-[18px]" />{'short' in l ? l.short : l.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <ConnectDialog />
    </>
  );
}

function Footer() {
  const { status } = useSession();
  return (
    <footer className="page pb-32 pt-24 md:pb-12">
      <div className="glass rounded-[32px] p-6 sm:p-10">
        <div className="flex flex-col gap-10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-3"><Mark size={44} /><span className="display text-[28px]">PeoplePad</span></div>
            <p className="display mt-6 max-w-md text-[34px] sm:text-[44px]">Tokenize yourself.</p>
            <Link to="/tokenize" className="press cta-hero mt-7 min-h-14 py-1.5 pl-1.5 pr-6 text-[16px]"><span className="orb size-11"><ScanFace className="size-5" /></span>Start my scan<ArrowRight className="size-4 opacity-70" /></Link>
          </div>
          <div className="grid grid-cols-2 gap-x-12 gap-y-3 text-[15px] font-bold sm:grid-cols-3">
            <Link className="hover:underline" to="/tokenize">Tokenize</Link><Link className="hover:underline" to="/people">People</Link><Link className="hover:underline" to="/invite">Invite</Link>
            <Link className="hover:underline" to="/docs">How it works</Link><Link className="hover:underline" to="/docs#fees">Fees</Link><Link className="hover:underline" to="/docs#rules">Rules</Link>
            {status?.links.x && <a className="hover:underline" href={status.links.x} target="_blank" rel="noreferrer">X</a>}
            <a className="hover:underline" href="https://pump.fun" target="_blank" rel="noreferrer">pump.fun</a>
          </div>
        </div>
        <div className="rule mt-10 pt-6 text-[13px] font-medium leading-relaxed text-ink/50">
          <p className="max-w-4xl">PeoplePad is a tool for making your own profile and creating your own coin on pump.fun from your own wallet. It is not an exchange, a broker or an adviser, and it never holds your funds. Coins are volatile and can go to zero. Only you can tokenize you: profiles of other people are created only after they sign in and agree.</p>
          <p className="mt-3 font-mono text-[11.5px] font-bold uppercase tracking-[0.1em]">© {new Date().getFullYear()} PeoplePad · Built on Solana</p>
        </div>
      </div>
    </footer>
  );
}

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, BookOpen, ChevronDown, LogOut, ScanFace, Send, UserRound, UsersRound, Wallet } from 'lucide-react';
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
    <button type="button" onClick={() => session.openConnect(true)} className="press cta-hero min-h-11 px-5 text-[14.5px]">Sign in</button>
  );
  const name = me.x ? `@${me.x.handle}` : shortAddress(me.wallet);
  const person = me.person; const live = person?.state === 'live' && person.slug;
  const go = (to: string) => { setOpen(false); navigate(to); };
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="press pill !min-h-11 !gap-2 !pr-3">
        <Avatar src={person?.media[person.coinImage]?.url ?? me.x?.avatar} name={person?.displayName || name} size={36} />
        <span className="max-w-[120px] truncate text-[14px]">{name}</span><ChevronDown className={cn('size-4 text-ink/70 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="slide-in raised absolute right-0 top-[calc(100%+10px)] z-50 w-64 rounded-[26px] p-2">
          <button role="menuitem" type="button" onClick={() => go(live ? `/p/${person.slug}` : '/tokenize')} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><UserRound className="size-4" />{live ? 'My page' : person ? 'Continue tokenizing' : 'Tokenize myself'}</button>
          <button role="menuitem" type="button" onClick={() => go('/invite')} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><Send className="size-4" />Invite someone</button>
          {!me.wallet && <button role="menuitem" type="button" onClick={() => { setOpen(false); session.openConnect(true); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><Wallet className="size-4" />Add a wallet</button>}
          {!me.x && session.status?.providers.x && <button role="menuitem" type="button" onClick={() => { setOpen(false); void session.signInWithX(window.location.pathname); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><XLogo className="size-4" />Link X</button>}
          <div className="rule mx-3 my-1.5" />
          {me.wallet && <p className="px-3 py-1.5 text-[13px] font-semibold text-ink/70">{shortAddress(me.wallet, 6)}</p>}
          <button role="menuitem" type="button" onClick={() => { setOpen(false); void session.signOut(); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left text-[14.5px] font-bold hover:bg-ink/5"><LogOut className="size-4" />Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { status } = useSession(); const location = useLocation();
  const bare = location.pathname.startsWith('/auth/');
  const [scrolled, setScrolled] = useState<boolean>(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on(); window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return (
    <>
      <div className="backdrop" aria-hidden />
      <div className="aurora aurora-a motion-reduce:hidden" aria-hidden /><div className="aurora aurora-b motion-reduce:hidden" aria-hidden />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      {!bare && (
        <header className="sticky top-0 z-40 pt-3 sm:pt-4">
          <div className="page">
            <nav aria-label="Main" className={cn('mx-auto flex items-center gap-2 rounded-full p-1.5 transition-[max-width,background,box-shadow] duration-700 ease-[cubic-bezier(.2,.8,.2,1)] sm:gap-3', scrolled ? 'glass-nav max-w-[1000px]' : 'max-w-[1360px]')}>
              <Link to="/" aria-label="PeoplePad home" className="press flex items-center gap-2.5 rounded-full py-1 pl-1 pr-3">
                <Mark size={40} className="rounded-[12px]" /><span className="display text-[23px]">PeoplePad</span>
              </Link>
              <div className="mx-auto hidden items-center gap-0.5 md:flex">
                {LINKS.map(l => (
                  <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('press whitespace-nowrap rounded-full px-4 py-2.5 text-[15px] font-bold tracking-[-0.01em] transition-colors', isActive ? 'bg-ink text-white' : 'text-ink hover:bg-white/70')}>
                    {l.label}
                  </NavLink>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-2 md:ml-0">
                {status?.coin && <CopyChip value={status.coin.mint} label="Contract address" className="hidden xl:inline-flex"><i className="pulse-dot size-1.5 rounded-full bg-up" />${status.coin.symbol} <span className="text-ink/70">{shortAddress(status.coin.mint)}</span></CopyChip>}
                {status?.preview && <span className="chip hidden whitespace-nowrap lg:inline-flex" title="Images, 3D and launches are simulated in this build. Nothing here is on-chain."><i className="size-1.5 rounded-full bg-dawn" />Preview build</span>}
                <Account />
              </div>
            </nav>
          </div>
        </header>
      )}
      <main id="main" className="page-enter relative" key={location.pathname}>{children}</main>
      {!bare && <Footer preview={Boolean(status?.preview)} />}
      {!bare && (
        <nav aria-label="Main, mobile" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),10px)] md:hidden">
          <div className="glass-nav mx-auto flex max-w-md items-stretch justify-between rounded-full p-1.5">
            {LINKS.map(l => (
              <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('press flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 rounded-full text-[12.5px] font-bold', isActive ? 'bg-ink text-white' : 'text-ink')}>
                <l.icon className="size-[19px]" />{'short' in l ? l.short : l.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <ConnectDialog />
    </>
  );
}

function Footer({ preview }: { preview: boolean }) {
  const { status } = useSession();
  const link = 'press inline-flex items-center gap-1 rounded-full py-1 text-[16px] font-bold hover:opacity-60';
  return (
    <footer className="page pb-32 pt-28 md:pb-10">
      <div className="flex flex-col gap-12 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="display text-[15vw] leading-[0.86] sm:text-[104px] lg:text-[132px]">Become<br /><span className="chrome-text">liquid.</span></p>
          <Link to="/tokenize" className="press cta-hero mt-9 min-h-[60px] py-1.5 pl-1.5 pr-7 text-[17px]"><span className="orb size-12"><ScanFace className="size-5" /></span>Tokenize myself</Link>
        </div>
        <div className="grid grid-cols-2 gap-x-14 gap-y-1.5 sm:grid-cols-3">
          <Link className={link} to="/tokenize">Tokenize</Link><Link className={link} to="/people">People</Link><Link className={link} to="/invite">Invite</Link>
          <Link className={link} to="/docs">How it works</Link><Link className={link} to="/docs#fees">Fees</Link><Link className={link} to="/docs#rules">Rules</Link>
          {status?.links.x && <a className={link} href={status.links.x} target="_blank" rel="noreferrer">X<ArrowUpRight className="size-4" /></a>}
          <a className={link} href="https://pump.fun" target="_blank" rel="noreferrer">pump.fun<ArrowUpRight className="size-4" /></a>
        </div>
      </div>
      <div className="rule mt-12 flex flex-col gap-4 pt-6 text-[14px] font-medium leading-relaxed text-ink/75 lg:flex-row lg:items-start lg:justify-between">
        <p className="max-w-3xl">PeoplePad is a tool for making your own profile and creating your own coin on pump.fun from your own wallet. It is not an exchange, a broker or an adviser, and it never holds your funds. Coins are volatile and can go to zero. Only you can tokenize you: profiles of other people are created only after they sign in and agree.</p>
        <p className="shrink-0 font-bold text-ink">© {new Date().getFullYear()} PeoplePad{preview && ' · Preview build, nothing here is on-chain'}</p>
      </div>
    </footer>
  );
}

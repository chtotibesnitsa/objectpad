import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, BookOpen, ChevronDown, House, LogOut, ScanFace, Send, UserRound, UsersRound, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { shortAddress } from '@/lib/format';
import { asset } from '@/lib/asset';
import { cn } from '@/lib/utils';
import { ConnectDialog, XLogo } from './ConnectDialog';
import { Avatar, CopyChip, Mark } from './ui';

const LINKS = [
  { to: '/people', label: 'People', icon: UsersRound },
  { to: '/invite', label: 'Invite', icon: Send },
  { to: '/docs', label: 'How it works', short: 'Guide', icon: BookOpen },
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
    <button type="button" onClick={() => session.openConnect(true)} className="press btn min-h-10 px-4 text-[14.5px]">Sign in</button>
  );
  const name = me.x ? `@${me.x.handle}` : shortAddress(me.wallet);
  const person = me.person; const live = person?.state === 'live' && person.slug;
  const go = (to: string) => { setOpen(false); navigate(to); };
  return (
    <div ref={box} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className="press pill !min-h-10 !gap-2 !pr-2.5">
        <Avatar src={person?.media[person.coinImage]?.url ? asset(person.media[person.coinImage]!.url) : me.x?.avatar} name={person?.displayName || name} size={32} />
        <span className="hidden max-w-[120px] truncate text-[14px] sm:block">{name}</span><ChevronDown className={cn('size-4 text-ink/70 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div role="menu" className="slide-in absolute right-0 top-[calc(100%+8px)] z-50 w-64 rounded-[20px] border border-line bg-white p-1.5 shadow-pop">
          <button role="menuitem" type="button" onClick={() => go(live ? `/p/${person.slug}` : '/tokenize')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-semibold hover:bg-mist"><UserRound className="size-4" />{live ? 'My page' : person ? 'Continue tokenizing' : 'Tokenize myself'}</button>
          <button role="menuitem" type="button" onClick={() => go('/invite')} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-semibold hover:bg-mist"><Send className="size-4" />Invite someone</button>
          {!me.wallet && <button role="menuitem" type="button" onClick={() => { setOpen(false); session.openConnect(true); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-semibold hover:bg-mist"><Wallet className="size-4" />Add a wallet</button>}
          {!me.x && session.status?.providers.x && <button role="menuitem" type="button" onClick={() => { setOpen(false); void session.signInWithX(window.location.pathname); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-semibold hover:bg-mist"><XLogo className="size-4" />Link X</button>}
          <div className="rule mx-3 my-1.5" />
          {me.wallet && <p className="px-3 py-1.5 text-[13px] font-semibold text-ink/70">{shortAddress(me.wallet, 6)}</p>}
          <button role="menuitem" type="button" onClick={() => { setOpen(false); void session.signOut(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-semibold hover:bg-mist"><LogOut className="size-4" />Sign out</button>
        </div>
      )}
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { status, me } = useSession(); const location = useLocation();
  const bare = location.pathname.startsWith('/auth/');
  const live = me?.person?.state === 'live';
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      {!bare && (
        <header className="glass-nav sticky top-0 z-40 border-b border-line">
          <nav aria-label="Main" className="page flex h-16 items-center gap-1">
            <Link to="/" aria-label="PeoplePad home" className="press mr-3 flex items-center gap-2.5 rounded-full py-1 pr-2">
              <Mark size={32} /><span className="text-[19px] font-bold tracking-[-0.03em]">PeoplePad</span>
            </Link>
            <div className="hidden items-center md:flex">
              {LINKS.map(l => (
                <NavLink key={l.to} to={l.to} className={({ isActive }) => cn('press rounded-full px-3.5 py-2 text-[15px] font-semibold transition-colors', isActive ? 'text-ink' : 'text-ink/65 hover:text-ink')}>
                  {l.label}
                </NavLink>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              {status?.coin && <CopyChip value={status.coin.mint} label="Contract address" className="hidden xl:inline-flex"><i className="pulse-dot size-1.5 rounded-full bg-up" />${status.coin.symbol} <span className="text-ink/65">{shortAddress(status.coin.mint)}</span></CopyChip>}
              {status?.preview && <span className="chip hidden whitespace-nowrap lg:inline-flex" title="The people are invented and their markets are simulated. Images, 3D and launches are simulated too. Nothing here is on-chain."><i className="size-1.5 rounded-full bg-signal" />Preview</span>}
              {!live && <Link to="/tokenize" className="press cta-hero hidden min-h-10 px-4 text-[14.5px] sm:inline-flex"><ScanFace className="size-4" />Tokenize yourself</Link>}
              <Account />
            </div>
          </nav>
        </header>
      )}
      <main id="main" className="page-enter relative" key={location.pathname}>{children}</main>
      {!bare && <Footer preview={Boolean(status?.preview)} />}
      {!bare && (
        <nav aria-label="Main, mobile" className="glass-nav fixed inset-x-0 bottom-0 z-40 border-t border-line pb-[env(safe-area-inset-bottom)] md:hidden">
          <div className="mx-auto grid max-w-md grid-cols-5 items-center px-2">
            {[{ to: '/', label: 'Home', icon: House }, LINKS[0]].map(l => <Tab key={l.to} {...l} />)}
            <Link to="/tokenize" aria-label="Tokenize yourself" className="press mx-auto -mt-5 flex size-14 items-center justify-center rounded-full bg-ink text-white shadow-pop"><ScanFace className="size-6" /></Link>
            {LINKS.slice(1).map(l => <Tab key={l.to} to={l.to} label={'short' in l ? l.short : l.label} icon={l.icon} />)}
          </div>
        </nav>
      )}
      <ConnectDialog />
    </>
  );
}

function Tab({ to, label, icon: Icon }: { to: string; label: string; icon: typeof House }) {
  return (
    <NavLink to={to} end className={({ isActive }) => cn('press flex h-[58px] flex-col items-center justify-center gap-1 text-[11.5px] font-semibold', isActive ? 'text-ink' : 'text-ink/55')}>
      <Icon className="size-[21px]" />{label}
    </NavLink>
  );
}

function Footer({ preview }: { preview: boolean }) {
  const { status } = useSession();
  const link = 'text-[14.5px] font-semibold text-ink/75 hover:text-ink';
  return (
    <footer className="mt-24 border-t border-line pb-28 pt-10 md:pb-10">
      <div className="page">
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Link to="/" className="flex items-center gap-2.5"><Mark size={28} /><span className="text-[17px] font-bold tracking-[-0.03em]">PeoplePad</span></Link>
            <p className="mt-3 text-[14.5px] font-medium leading-relaxed text-ink/75">The launchpad where the coin is a person. Only you can tokenize you.</p>
          </div>
          <div className="flex flex-wrap gap-x-7 gap-y-3">
            <Link className={link} to="/tokenize">Tokenize yourself</Link><Link className={link} to="/people">People</Link><Link className={link} to="/invite">Invite</Link>
            <Link className={link} to="/docs">How it works</Link><Link className={link} to="/docs#fees">Fees</Link><Link className={link} to="/docs#rules">Rules</Link>
            {status?.links.x && <a className={cn(link, 'inline-flex items-center gap-1')} href={status.links.x} target="_blank" rel="noreferrer">X<ArrowUpRight className="size-3.5" /></a>}
            <a className={cn(link, 'inline-flex items-center gap-1')} href="https://pump.fun" target="_blank" rel="noreferrer">pump.fun<ArrowUpRight className="size-3.5" /></a>
          </div>
        </div>
        <p className="mt-8 max-w-4xl text-[13px] font-medium leading-relaxed text-ink/65">PeoplePad is a tool for making your own profile and creating your own coin on pump.fun from your own wallet. It is not an exchange, a broker or an adviser, and it never holds your funds. Coins are volatile and can go to zero. Profiles of other people are created only after they sign in and agree.</p>
        <p className="mt-4 text-[13px] font-semibold text-ink/65">© {new Date().getFullYear()} PeoplePad{preview && ' · Preview build: invented people, simulated markets, nothing on-chain'}</p>
      </div>
    </footer>
  );
}

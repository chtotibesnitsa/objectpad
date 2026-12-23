import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, AtSign, Megaphone } from 'lucide-react';
import { cleanHandle, validHandle, type Callout } from '@shared/types';
import { useCallouts } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { api, errorCode, errorText } from '@/lib/api';
import { asset } from '@/lib/asset';
import { xIntent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { XLogo } from './ConnectDialog';
import { ErrorNote, Spinner, useToast } from './ui';

/** Where a handle's public X picture comes from. Preview builds can ship the pictures as files instead. */
const pictureOf = (handle: string): string => (import.meta.env.VITE_PP_AVATARS === 'local' ? asset(`callouts/${handle.toLowerCase()}.jpg`) : `https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`);
const TONES = ['#FFD9CC', '#D6E4FF', '#DDF3E4', '#F3E3FF', '#FFF0C2', '#E3E3DF'];

function Face({ handle }: { handle: string }) {
  const [ok, setOk] = useState<boolean>(true); const tone = TONES[[...handle].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span className="relative flex size-full items-start justify-center overflow-hidden pt-[22%] text-[64px] font-bold tracking-[-0.04em] text-ink/80" style={{ background: tone }}>
      {handle.slice(0, 1).toUpperCase()}
      {ok && <img src={pictureOf(handle)} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setOk(false)} className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}

function Card({ c, mine, onCall, busy }: { c: Callout; mine: boolean; onCall: (handle: string) => void; busy: boolean }) {
  const url = typeof window === 'undefined' ? '' : window.location.origin;
  return (
    <li className="group relative w-[220px] shrink-0 snap-start overflow-hidden rounded-[24px] bg-mist shadow-card sm:w-[236px]">
      <div className="relative aspect-[4/4.6]">
        <Face handle={c.handle} />
        <span className="lg-dark absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold">{c.state === 'joined' ? 'Here now' : 'Not here yet'}</span>
        <div className="lg-dark absolute inset-x-2.5 bottom-2.5 rounded-[18px] p-3.5">
          <p className="flex items-center gap-1.5 truncate text-[16px] font-bold"><XLogo className="size-3.5 shrink-0" />@{c.handle}</p>
          <p className="tnum mt-0.5 text-[13px] font-semibold text-white/80">{c.callers === 0 ? 'Be the first to call' : `${c.callers.toLocaleString('en-US')} ${c.callers === 1 ? 'person' : 'people'} called`}</p>
          <div className="mt-3 flex gap-1.5">
            {c.state === 'joined' && c.slug ? <Link to={`/p/${c.slug}`} className="press flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[13.5px] font-bold text-ink">Open page<ArrowRight className="size-3.5" /></Link>
              : mine ? <Link to="/tokenize" className="press flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[13.5px] font-bold text-ink">This is you. Claim it<ArrowRight className="size-3.5" /></Link>
              : <>
                <button type="button" onClick={() => onCall(c.handle)} disabled={busy} className="press flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[13.5px] font-bold text-ink"><Megaphone className="size-3.5" />Call out</button>
                <a href={xIntent(`@${c.handle} you got called out on PeoplePad. Your seat is open: your face in 3D, your own coin, the launch paid for, the fees yours.`, url)} target="_blank" rel="noreferrer" aria-label={`Post to @${c.handle} on X`} className="press flex size-9 shrink-0 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"><XLogo className="size-3.5" /></a>
              </>}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Calls a handle out for the signed-in account, opening the sign-in sheet first when nobody is signed in. */
export function useCallOut() {
  const session = useSession(); const client = useQueryClient(); const toast = useToast();
  const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const call = async (h: string): Promise<boolean> => {
    if (!session.me) { session.openConnect(true); return false; }
    setBusy(true); setError(null);
    try {
      const c = await api<Callout>('/callouts', { body: { handle: h } });
      client.setQueryData<Callout[]>(['callouts'], old => { const rest = (old ?? []).filter(x => x.handle.toLowerCase() !== c.handle.toLowerCase()); return [...rest, c].sort((a, b) => b.callers - a.callers); });
      toast(`@${c.handle} called out`); return true;
    } catch (e) { setError(errorCode(e) === 'UNAUTHORIZED' ? 'Sign in first, then call them out.' : errorText(e)); return false; }
    finally { setBusy(false); }
  };
  return { call, busy, error };
}

/**
 * Call-outs: anyone on X can be asked to join. A call-out is a handle and a count, nothing more. No picture is
 * generated, no 3D model, no coin, until the owner of that account signs in with X and tokenizes themself.
 */
export function Callouts({ className, lead }: { className?: string; lead?: ReactNode }) {
  const list = useCallouts(); const session = useSession(); const { call, busy, error } = useCallOut();
  const [handle, setHandle] = useState<string>(''); const clean = cleanHandle(handle); const myHandle = session.me?.x?.handle.toLowerCase();
  const submit = (e: FormEvent) => { e.preventDefault(); if (validHandle(clean)) void call(clean).then(ok => { if (ok) setHandle(''); }); };
  const items = list.data ?? [];
  return (
    <div className={className}>
      <div className="grid items-end gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
      <div>{lead}</div>
      <div>
      <form onSubmit={submit} className="flex max-w-[460px] items-center gap-1.5 rounded-full border border-line bg-white p-1.5 shadow-card transition-colors focus-within:border-ink">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mist"><AtSign className="size-5" /></span>
        <input value={handle} onChange={e => setHandle(e.target.value)} maxLength={60} placeholder="any X handle" aria-label="X handle to call out" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !px-2 !py-2 !shadow-none" />
        <button type="submit" disabled={busy || !validHandle(clean)} className="press cta-hero min-h-11 shrink-0 px-5 text-[15px]">{busy ? <Spinner /> : <Megaphone className="size-4" />}Call out</button>
      </form>
      <ErrorNote className="mt-3 max-w-[460px]">{error}</ErrorNote>
      </div>
      </div>
      {items.length > 0 && (
        <ul className={cn('no-scrollbar -mx-4 mt-6 flex snap-x gap-3 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:gap-4 sm:px-6 lg:-mx-8 lg:px-8')}>
          {items.map(c => <Card key={c.handle} c={c} mine={!!myHandle && myHandle === c.handle.toLowerCase()} onCall={h => void call(h)} busy={busy} />)}
        </ul>
      )}
    </div>
  );
}

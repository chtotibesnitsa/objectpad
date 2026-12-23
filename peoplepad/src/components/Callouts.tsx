import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, AtSign, Megaphone } from 'lucide-react';
import { cleanHandle, validHandle, type Callout } from '@shared/types';
import { useCallouts } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { api, errorCode, errorText } from '@/lib/api';
import { FRAMED, asset } from '@/lib/asset';
import { xIntent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { XLogo } from './ConnectDialog';
import { ErrorNote, Spinner, useToast } from './ui';

/**
 * A handle's public X picture. The build bakes the featured handles' pictures into /callouts; anyone else's is asked
 * for at view time; and when neither answers, the tile shows the handle's first letter.
 */
const sources = (handle: string): string[] => [asset(`callouts/${handle.toLowerCase()}.jpg`), ...(FRAMED ? [] : [`https://unavatar.io/x/${encodeURIComponent(handle)}?fallback=false`])];
const TONES = ['#FFD9CC', '#D6E4FF', '#DDF3E4', '#F3E3FF', '#FFF0C2', '#E3E3DF'];

function Face({ handle }: { handle: string }) {
  const list = sources(handle); const [at, setAt] = useState<number>(0); const tone = TONES[[...handle].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length];
  return (
    <span className="dots relative flex size-full items-start justify-center overflow-hidden pt-[16%] text-[96px] leading-none text-ink/80" style={{ background: tone }}>
      {handle.replace(/_/g, '').slice(0, 1).toUpperCase()}
      {at < list.length && <img key={at} src={list[at]} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setAt(at + 1)} className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]" />}
    </span>
  );
}

function Card({ c, mine, onCall, busy }: { c: Callout; mine: boolean; onCall: (handle: string) => void; busy: boolean }) {
  const url = typeof window === 'undefined' ? '' : window.location.origin;
  return (
    <li className="group relative overflow-hidden rounded-[24px] bg-mist shadow-card">
      <div className="relative aspect-[4/5]">
        <Face handle={c.handle} />
        <span className="lg-dark readout absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full px-2.5 py-1.5 !text-[10px]"><i className={cn('size-1.5 rounded-full', c.state === 'joined' ? 'live-dot bg-[#3DDC97]' : 'bg-signal')} />{c.state === 'joined' ? 'Live' : 'Not here yet'}</span>
        {c.callers > 0 && <span className="lg-dark absolute right-2.5 top-2.5 flex items-baseline gap-1 rounded-full px-2.5 py-1"><b className="dots text-[18px] leading-none">{c.callers.toLocaleString('en-US')}</b><span className="readout !text-[9px] text-white/75">{c.callers === 1 ? 'call' : 'calls'}</span></span>}
        <div className="lg-dark sheen absolute inset-x-2 bottom-2 rounded-[18px] p-3 sm:inset-x-2.5 sm:bottom-2.5 sm:p-3.5">
          <p className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold sm:text-[16px]"><XLogo className="size-3.5 shrink-0" /><span className="truncate">@{c.handle}</span></p>
          <div className="mt-3 flex gap-1.5">
            {c.state === 'joined' && c.slug ? <Link to={`/p/${c.slug}`} className="press flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[13.5px] font-bold text-ink">Open page<ArrowRight className="size-3.5" /></Link>
              : mine ? <Link to="/tokenize" className="press flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[13.5px] font-bold text-ink">This is you. Claim it<ArrowRight className="size-3.5" /></Link>
              : <>
                <button type="button" onClick={() => onCall(c.handle)} disabled={busy} className="press flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-[13.5px] font-bold text-ink"><Megaphone className="size-3.5" />Call out</button>
                <a href={xIntent(`@${c.handle} you got called out on PeoplePad. Your seat is open: your face in 3D, your own coin, the launch paid for, the fees yours.`, url)} target="_blank" rel="noreferrer" aria-label={`Post to @${c.handle} on X`} className="press flex size-10 shrink-0 items-center justify-center rounded-full bg-white/20 text-white hover:bg-white/30"><XLogo className="size-3.5" /></a>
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
  const input = useRef<HTMLInputElement>(null);
  const submit = (e: FormEvent) => { e.preventDefault(); if (validHandle(clean)) void call(clean).then(ok => { if (ok) setHandle(''); }); };
  const items = list.data ?? [];
  return (
    <div className={className}>
      <div className="grid items-end gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
      <div>{lead}</div>
      <div>
      <form onSubmit={submit} className="flex max-w-[460px] items-center gap-1.5 rounded-full border border-line bg-white p-1.5 shadow-card transition-colors focus-within:border-ink">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-mist"><AtSign className="size-5" /></span>
        <input ref={input} value={handle} onChange={e => setHandle(e.target.value)} maxLength={60} placeholder="any X handle" aria-label="X handle to call out" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 !rounded-none !border-0 !bg-transparent !px-2 !py-2 !shadow-none" />
        <button type="submit" disabled={busy || !validHandle(clean)} className="press cta-hero min-h-11 shrink-0 px-5 text-[15px]">{busy ? <Spinner /> : <Megaphone className="size-4" />}Call out</button>
      </form>
      <ErrorNote className="mt-3 max-w-[460px]">{error}</ErrorNote>
      </div>
      </div>
      {items.length > 0 && (
        <ul className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {items.map(c => <Card key={c.handle} c={c} mine={!!myHandle && myHandle === c.handle.toLowerCase()} onCall={h => void call(h)} busy={busy} />)}
          <li>
            <button type="button" onClick={() => { input.current?.focus(); input.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }} className="press flex aspect-[4/5] w-full flex-col items-center justify-center gap-3 rounded-[24px] border-2 border-dashed border-ink/20 p-4 text-center transition-colors hover:border-ink">
              <span className="flex size-14 items-center justify-center rounded-full bg-ink text-white"><AtSign className="size-6" /></span>
              <span className="text-[17px] font-bold leading-tight">Who is missing?</span>
              <span className="readout text-ink/65">Call out any handle</span>
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { ArrowUpRight, FlaskConical, ShieldCheck, Smartphone } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useSession } from '@/lib/session';
import { IS_MOBILE, phantomDeepLink, previewWallet, wallets, type WalletOption } from '@/lib/wallet';
import { errorText } from '@/lib/api';
import { cleanHandle, validHandle } from '@shared/types';
import { Dialog, ErrorNote, Spinner } from './ui';

const XLogo = ({ className }: { className?: string }) => <svg viewBox="0 0 24 24" aria-hidden className={className} fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>;
export { XLogo };

const WALLET_TINT: Record<string, string> = { phantom: '#AB9FF2', solflare: '#FFC62E', backpack: '#E33E3F', preview: '#12A150' };

/** Sign-in sheet: a Solana wallet (free signature) or X. Opened from anywhere with `session.openConnect(true)`. */
export function ConnectDialog() {
  const session = useSession(); const location = useLocation();
  const [busy, setBusy] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  const [options, setOptions] = useState<WalletOption[]>([]); const [preview, setPreview] = useState<WalletOption | null>(null); const [handle, setHandle] = useState<string>('');
  const open = session.connectOpen; const isPreview = !!session.status?.preview;
  useEffect(() => { if (!open) return; setError(null); setOptions(wallets()); if (isPreview) void previewWallet().then(setPreview); }, [open, isPreview]);

  const close = () => session.openConnect(false);
  const pick = async (option: WalletOption) => {
    setBusy(option.id); setError(null);
    try { await session.signIn(option); close(); }
    catch (e) { setError(/reject|denied|cancel/i.test(errorText(e)) ? 'You closed the wallet request. Nothing was signed.' : errorText(e)); }
    finally { setBusy(null); }
  };
  const withX = async () => {
    const h = cleanHandle(handle);
    if (isPreview && h && !validHandle(h)) { setError('Check the handle: letters, numbers and underscores, up to 15 characters.'); return; }
    setBusy('x'); setError(null);
    try { await session.signInWithX(location.pathname + location.search, isPreview ? h || undefined : undefined); }
    catch (e) { setError(errorText(e)); setBusy(null); }
  };
  const installed = options.filter(o => o.provider); const missing = options.filter(o => !o.provider);
  const needsWallet = !!session.me && !session.me.wallet;

  return (
    <Dialog open={open} onClose={close} title={needsWallet ? 'Add your wallet' : 'Sign in'}>
      <p className="-mt-2 mb-5 text-[15px] font-medium leading-relaxed text-ink/65">{needsWallet ? 'Your coin is created from your own Solana wallet, so pump.fun pays the creator fees straight to you.' : 'Use a Solana wallet. Signing in is a free signature and never moves funds.'}</p>
      <div className="grid gap-2.5">
        {installed.map(o => <WalletRow key={o.id} option={o} busy={busy === o.id} disabled={!!busy} onClick={() => void pick(o)} note="Detected" />)}
        {IS_MOBILE && !installed.length && (
          <a href={phantomDeepLink()} className="press raised flex items-center gap-3.5 rounded-[20px] p-3">
            <span className="flex size-11 items-center justify-center rounded-[14px] text-white" style={{ background: WALLET_TINT.phantom }}><Smartphone className="size-5" /></span>
            <span className="flex-1"><span className="block text-[15px] font-bold">Open in Phantom</span><span className="block text-[13px] font-medium text-ink/55">Continues inside the Phantom app</span></span>
            <ArrowUpRight className="size-4 text-ink/40" />
          </a>
        )}
        {preview && <WalletRow option={preview} busy={busy === 'preview'} disabled={!!busy} onClick={() => void pick(preview)} note="Preview only" icon={<FlaskConical className="size-5" />} line="A throwaway key made in this browser. No funds, no install." />}
        {!IS_MOBILE && missing.map(o => (
          <a key={o.id} href={o.install} target="_blank" rel="noreferrer" className="press flex items-center gap-3.5 rounded-[20px] p-3 shadow-[inset_0_0_0_1.5px_rgba(12,13,16,.1)] transition-colors hover:bg-white/60">
            <span className="flex size-11 items-center justify-center rounded-[14px] font-display text-[18px] font-extrabold text-white opacity-80" style={{ background: WALLET_TINT[o.id] }}>{o.name[0]}</span>
            <span className="flex-1 text-[15px] font-bold text-ink/70">{o.name}</span>
            <span className="spec !text-ink/45">Install</span><ArrowUpRight className="size-4 text-ink/40" />
          </a>
        ))}
      </div>
      {!needsWallet && session.status?.providers.x && (
        <>
          <div className="my-5 flex items-center gap-3"><span className="rule flex-1" /><span className="spec !text-ink/40">or</span><span className="rule flex-1" /></div>
          {isPreview && <input value={handle} onChange={e => setHandle(e.target.value)} placeholder="Preview: type any X handle" aria-label="X handle for the preview" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="mb-2.5 w-full" />}
          <button type="button" onClick={() => void withX()} disabled={!!busy} className="press flex min-h-14 w-full items-center justify-center gap-2.5 rounded-full bg-ink text-[15px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_18px_30px_-16px_rgba(12,13,16,.6)]">
            {busy === 'x' ? <Spinner /> : <XLogo className="size-4" />}Continue with X
          </button>
          <p className="mt-2.5 text-center text-[13px] font-medium text-ink/50">X sign-in is how invited people confirm it is really them.</p>
        </>
      )}
      <ErrorNote className="mt-4">{error}</ErrorNote>
      <p className="mt-5 flex items-start gap-2 text-[13px] font-medium leading-relaxed text-ink/50"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-up" />PeoplePad never sees your keys. Every transaction is shown in your wallet before you approve it.</p>
    </Dialog>
  );
}

function WalletRow({ option, busy, disabled, onClick, note, icon, line }: { option: WalletOption; busy: boolean; disabled: boolean; onClick: () => void; note: string; icon?: React.ReactNode; line?: string }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="press raised lift flex w-full items-center gap-3.5 rounded-[20px] p-3 text-left">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[14px] font-display text-[18px] font-extrabold text-white" style={{ background: WALLET_TINT[option.id] }}>{icon ?? option.name[0]}</span>
      <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold">{option.name}</span>{line && <span className="block text-[13px] font-medium leading-snug text-ink/55">{line}</span>}</span>
      {busy ? <Spinner /> : <span className="spec flex items-center gap-1.5 !text-ink/55"><i className="size-1.5 rounded-full bg-up" />{note}</span>}
    </button>
  );
}

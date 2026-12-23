import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, AtSign, Check, Link2, ShieldCheck, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { api, errorText } from '@/lib/api';
import { ago, xIntent } from '@/lib/format';
import { MAX_LAUNCHER_BPS, cleanHandle, pct, validHandle } from '@shared/types';
import { XLogo } from '@/components/ConnectDialog';
import { CopyChip, ErrorNote, Liquid, SectionHead, Spinner } from '@/components/ui';
import { cn } from '@/lib/utils';

type Sent = { handle: string; state: 'pending' | 'accepted' | 'declined' | 'expired'; createdAt: number };
const STATE: Record<Sent['state'], { label: string; tone: string }> = {
  pending: { label: 'Waiting', tone: 'bg-[#F5B83D]' }, accepted: { label: 'Accepted', tone: 'bg-up' }, declined: { label: 'Declined', tone: 'bg-ink/40' }, expired: { label: 'Expired', tone: 'bg-ink/25' },
};

export default function Invite() {
  const session = useSession(); const { me } = session; const client = useQueryClient();
  const [handle, setHandle] = useState<string>(''); const [note, setNote] = useState<string>(''); const [bps, setBps] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null); const [made, setMade] = useState<{ url: string; handle: string } | null>(null);
  const sent = useQuery({ queryKey: ['invites', me?.id], enabled: !!me, queryFn: () => api<{ invites: Sent[] }>('/invites').then(r => r.invites) });
  const clean = cleanHandle(handle); const valid = validHandle(clean);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!valid) return; setBusy(true); setError(null);
    try { const out = await api<{ url: string; handle: string }>('/invites', { body: { handle: clean, note, launcherBps: me?.wallet ? bps : 0 } }); setMade(out); setHandle(''); setNote(''); void client.invalidateQueries({ queryKey: ['invites'] }); }
    catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  };
  return (
    <div className="page pb-10 pt-10 sm:pt-14">
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,.95fr)_minmax(0,1.05fr)] lg:gap-14">
        <div>
          <SectionHead code="PP" label="Invite" title={<>Bring someone.<br />They decide.</>}>You cannot tokenize another person. You can invite them. An invitation is only a link: no face, no 3D model and no coin exist until they sign in with their own X account and agree.</SectionHead>
          <ol className="mt-8 grid gap-4">
            {[
              { icon: AtSign, t: 'You enter their X handle', l: 'We make a private link for that handle only.' },
              { icon: XLogo, t: 'They sign in with X', l: 'Only the owner of that X account can open the invitation.' },
              { icon: ShieldCheck, t: 'They scan and launch themselves', l: 'Their wallet creates the coin, so the creator fees are theirs. They may share up to 20% with you.' },
            ].map((s, i) => (
              <li key={s.t} className="flex gap-4">
                <span className="raised flex size-12 shrink-0 items-center justify-center rounded-full"><s.icon className="size-5" /></span>
                <span><span className="block text-[17px] font-extrabold"><span className="mr-2 font-mono text-[13px] text-ink/40">0{i + 1}</span>{s.t}</span><span className="mt-1 block text-[15px] font-medium leading-relaxed text-ink/60">{s.l}</span></span>
              </li>
            ))}
          </ol>
        </div>

        <div className="grid gap-4">
          <Liquid className="rounded-[34px] p-5 sm:p-8">
            {!me ? (
              <div>
                <h2 className="display text-[30px]">Sign in to invite</h2>
                <p className="mt-3 text-[15.5px] font-medium leading-relaxed text-ink/60">Invitations are tied to your account, so the person you invite can see who asked.</p>
                <button type="button" onClick={() => session.openConnect(true)} className="press cta-hero mt-6 min-h-[58px] px-7 text-[16px]"><Wallet className="size-5" />Sign in</button>
              </div>
            ) : made ? (
              <div className="slide-in">
                <p className="lab"><Check className="size-4 text-up" strokeWidth={3} />Invitation ready</p>
                <h2 className="display mt-3 text-[30px]">Send this to @{made.handle}</h2>
                <p className="mt-3 text-[15.5px] font-medium leading-relaxed text-ink/60">The link works once, for that X account only, and expires in 14 days.</p>
                <CopyChip value={made.url} label="Invitation link" className="mt-5 max-w-full !py-3 !pl-4"><Link2 className="size-4 shrink-0" /><span className="truncate">{made.url.replace(/^https?:\/\//, '')}</span></CopyChip>
                <div className="mt-5 flex flex-wrap gap-3">
                  <a href={xIntent(`@${made.handle} I think you should tokenize yourself. Your face, your 3D double, your coin, your fees.`, made.url)} target="_blank" rel="noreferrer" className="press btn min-h-12 px-5 text-[14.5px]"><XLogo className="size-4" />Post it to them on X</a>
                  <button type="button" onClick={() => setMade(null)} className="press btn-ghost min-h-12 px-5 text-[14.5px]">Invite someone else</button>
                </div>
              </div>
            ) : (
              <form onSubmit={submit} className="grid gap-5">
                <h2 className="display text-[30px]">Who should be on PeoplePad?</h2>
                <div className="field">
                  <label htmlFor="pp-handle">Their X handle</label>
                  <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-[17px] font-extrabold text-ink/40">@</span><input id="pp-handle" value={handle} onChange={e => setHandle(e.target.value)} placeholder="handle" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="w-full !pl-9 font-mono !font-extrabold" /></div>
                </div>
                <div className="field"><label htmlFor="pp-note">A note for them <span className="font-medium text-ink/40">(optional)</span></label><textarea id="pp-note" value={note} onChange={e => setNote(e.target.value)} maxLength={200} rows={2} placeholder="Why you think they should do it" /></div>
                {me.wallet ? (
                  <div>
                    <label className="flex items-center justify-between text-[14px]"><span>Ask for a share of their creator fees</span><span className="tnum font-mono font-extrabold">{pct(bps)}</span></label>
                    <input type="range" min={0} max={MAX_LAUNCHER_BPS} step={100} value={bps} onChange={e => setBps(Number(e.target.value))} className="mt-3 w-full !rounded-full !p-0 accent-[#0C0D10]" aria-label="Requested share" />
                    <p className="mt-2 text-[13px] font-medium text-ink/50">It is a request. They see it, and they can lower it or turn it off before launch.</p>
                  </div>
                ) : <p className="sunk rounded-[18px] px-4 py-3 text-[14px] font-semibold text-ink/60">Add a wallet if you want to ask for a share of their fees. Without one, the invitation is just a nudge.</p>}
                <ErrorNote>{error}</ErrorNote>
                <button type="submit" disabled={!valid || busy} className="press cta-hero min-h-[58px] justify-center px-7 text-[16px]">{busy && <Spinner />}Create invitation<ArrowRight className="size-5 opacity-70" /></button>
              </form>
            )}
          </Liquid>
          {me && (sent.data?.length ?? 0) > 0 && (
            <div className="glass rounded-[28px] p-5">
              <p className="lab">Your invitations</p>
              <ul className="mt-3 grid gap-1">
                {sent.data!.map(s => (
                  <li key={`${s.handle}-${s.createdAt}`} className="flex items-center justify-between gap-4 rounded-2xl px-1 py-2.5 text-[15px] font-bold">
                    <span className="font-mono">@{s.handle}</span>
                    <span className="flex items-center gap-3 text-[13px] text-ink/55"><span className="hidden sm:inline">{ago(s.createdAt)}</span><span className="chip !py-1 !text-[10.5px]"><i className={cn('size-1.5 rounded-full', STATE[s.state].tone)} />{STATE[s.state].label}</span></span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

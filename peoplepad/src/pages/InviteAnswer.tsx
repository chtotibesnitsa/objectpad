import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Check, ShieldCheck, X } from 'lucide-react';
import { useSession } from '@/lib/session';
import { api, errorText } from '@/lib/api';
import { pct, type InvitePreview, type PersonDraft } from '@shared/types';
import { XLogo } from '@/components/ConnectDialog';
import { ErrorNote, Liquid, Spinner } from '@/components/ui';

export default function InviteAnswer() {
  const { token } = useParams(); const session = useSession(); const navigate = useNavigate(); const { me, status } = session;
  const invite = useQuery({ queryKey: ['invite', token], queryFn: () => api<InvitePreview>(`/invites/${token}`, { auth: false }), retry: false });
  const [busy, setBusy] = useState<'accept' | 'decline' | 'x' | null>(null); const [error, setError] = useState<string | null>(null); const [declined, setDeclined] = useState<boolean>(false);
  const data = invite.data;
  const answer = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'decline'); setError(null);
    try { const out = await api<{ person: PersonDraft | null }>(`/invites/${token}/${accept ? 'accept' : 'decline'}`, { body: {} }); if (accept && out.person) { session.setPerson(out.person); navigate('/tokenize'); } else setDeclined(true); }
    catch (e) { setError(errorText(e)); } finally { setBusy(null); }
  };
  const withX = async () => { setBusy('x'); setError(null); try { await session.signInWithX(`/i/${token}`, status?.preview ? data?.handle : undefined); } catch (e) { setError(errorText(e)); setBusy(null); } };
  const matches = !!me?.x && !!data && me.x.handle.toLowerCase() === data.handle.toLowerCase();

  return (
    <div className="page flex min-h-[70vh] items-center justify-center pb-10 pt-10">
      <Liquid className="w-full max-w-xl rounded-[36px] p-6 sm:p-10">
        {invite.isLoading ? <p role="status" className="eyebrow flex items-center gap-2.5 text-ink/50"><Spinner />Opening the invitation</p>
          : !data ? (
            <><p className="lab">Invitation</p><h1 className="display mt-4 text-[36px]">This link does not work.</h1><p className="mt-3 text-[16px] font-medium text-ink/60">{errorText(invite.error)}</p><Link to="/" className="press btn mt-7 min-h-12 px-6 text-[15px]">Go to PeoplePad</Link></>
          ) : declined || data.state === 'declined' ? (
            <><p className="lab">Declined</p><h1 className="display mt-4 text-[36px]">Done. Nothing was created.</h1><p className="mt-3 text-[16px] font-medium leading-relaxed text-ink/60">No profile, image, model or coin exists for @{data.handle}. If you change your mind, you can always tokenize yourself from the home page.</p><Link to="/" className="press btn mt-7 min-h-12 px-6 text-[15px]">Go to PeoplePad</Link></>
          ) : data.state !== 'pending' ? (
            <><p className="lab">Invitation</p><h1 className="display mt-4 text-[36px]">{data.state === 'accepted' ? 'Already accepted.' : 'This invitation expired.'}</h1><p className="mt-3 text-[16px] font-medium text-ink/60">{data.state === 'accepted' ? 'Continue from your profile.' : 'Ask for a new one, or start on your own.'}</p><Link to="/tokenize" className="press btn mt-7 min-h-12 px-6 text-[15px]">Tokenize myself<ArrowRight className="size-4" /></Link></>
          ) : (
            <>
              <p className="lab">Invitation for @{data.handle}</p>
              <h1 className="display mt-4 text-[38px] sm:text-[46px]">{data.invitedBy} thinks you should tokenize yourself.</h1>
              {data.note && <blockquote className="sunk mt-5 rounded-[20px] px-5 py-4 text-[16px] font-semibold leading-relaxed text-ink/75">“{data.note}”</blockquote>}
              <ul className="mt-6 grid gap-3 text-[15px] font-semibold text-ink/70">
                <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-up" />Nothing about you exists here yet. No photo, no model, no coin.</li>
                <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-up" />If you accept, you scan yourself and your own wallet creates the coin.</li>
                <li className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-up" />{data.launcherBps > 0 ? `${data.invitedBy} asked for ${pct(data.launcherBps)} of your creator fees. You can lower it or turn it off.` : 'All creator fees are yours.'}</li>
              </ul>
              <ErrorNote className="mt-5">{error}</ErrorNote>
              {!me?.x ? (
                <>
                  <button type="button" onClick={() => void withX()} disabled={!!busy || !status?.providers.x} className="press mt-7 flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-full bg-ink text-[16px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_18px_30px_-16px_rgba(12,13,16,.6)] disabled:opacity-50">{busy === 'x' ? <Spinner /> : <XLogo className="size-4" />}Sign in with X to answer</button>
                  <p className="mt-3 text-center text-[13px] font-medium text-ink/50">{status?.providers.x ? `Only @${data.handle} can open this.` : 'X sign-in is not connected yet.'}</p>
                </>
              ) : !matches ? (
                <p className="sunk mt-7 rounded-[18px] px-4 py-3.5 text-[15px] font-bold text-ink/65">You are signed in as @{me.x.handle}. This invitation is for @{data.handle}.</p>
              ) : (
                <div className="mt-7 flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={() => void answer(true)} disabled={!!busy} className="press cta-hero min-h-[58px] flex-1 justify-center whitespace-nowrap px-7 text-[16px]">{busy === 'accept' ? <Spinner /> : <Check className="size-5" />}Accept and start</button>
                  <button type="button" onClick={() => void answer(false)} disabled={!!busy} className="press btn-ghost min-h-[52px] px-6 text-[15px]">{busy === 'decline' ? <Spinner /> : <X className="size-4" />}Decline</button>
                </div>
              )}
            </>
          )}
      </Liquid>
    </div>
  );
}

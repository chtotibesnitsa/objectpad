import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Box, Check, ExternalLink, Landmark, PartyPopper, RefreshCw, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { api, errorCode, errorText } from '@/lib/api';
import { sendTransaction } from '@/lib/wallet';
import { shortAddress, xIntent } from '@/lib/format';
import { MAX_LAUNCHER_BPS, MEDIA_KINDS, MEDIA_LABEL, ROLES, pct, tickerOf, validTicker, type FeeMode, type Role, type MediaKind, type PersonDraft, type PhotoView, type Shareholder } from '@shared/types';
import { Capture } from '@/components/Capture';
import { CoinStage } from '@/components/CoinStage';
import { PointCloud } from '@/three/PointCloud';
import { takePhoto } from '@/lib/pending';
import { asset } from '@/lib/asset';
import { FeeFlow, feeShares } from '@/components/FeeFlow';
import { XLogo } from '@/components/ConnectDialog';
import { CopyChip, ErrorNote, Liquid, Seg, Spinner, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';
import { NAME_KEY } from './Home';

const Viewer = lazy(() => import('@/three/Viewer'));

type StepId = 'signin' | 'consent' | 'scan' | 'create' | 'coin' | 'launch';
const STEPS: { id: StepId; label: string }[] = [
  { id: 'signin', label: 'Sign in' }, { id: 'consent', label: 'Agree' }, { id: 'scan', label: 'Scan' }, { id: 'create', label: 'Create' }, { id: 'coin', label: 'Coin' }, { id: 'launch', label: 'Launch' },
];
const SIG_KEY = 'peoplepad.launchSignature';
/** Set once the coin step was saved in this tab, so a reload lands on the review instead of skipping it. */
const COIN_KEY = 'peoplepad.coinSaved';
const wait = (ms: number) => new Promise<void>(r => window.setTimeout(r, ms));

/** The furthest step this draft has unlocked. */
function reachedStep(signedIn: boolean, p: PersonDraft | null): StepId {
  if (!signedIn || !p) return 'signin';
  if (!p.consent) return 'consent';
  if (!p.photos.face && !MEDIA_KINDS.some(k => p.media[k])) return 'scan';
  if (!MEDIA_KINDS.some(k => p.media[k])) return 'create';
  if (p.displayName.length < 2 || !validTicker(p.ticker)) return 'coin';
  return 'launch';
}

function Panel({ title, lead, children, eyebrow }: { title: string; lead?: ReactNode; children: ReactNode; eyebrow: string }) {
  return (
    <Liquid className="slide-in rounded-[24px] p-5 sm:p-8 lg:p-10">
      <p className="text-[14px] font-semibold text-ink/65">{eyebrow}</p>
      <h1 className="display mt-2 text-[32px] sm:text-[44px]">{title}</h1>
      {lead && <p className="mt-3 max-w-2xl text-[16.5px] font-medium leading-relaxed text-ink/75">{lead}</p>}
      <div className="mt-7">{children}</div>
    </Liquid>
  );
}
const Primary = ({ children, onClick, disabled, busy, type = 'button' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; busy?: boolean; type?: 'button' | 'submit' }) => (
  <button type={type} onClick={onClick} disabled={disabled || busy} className="press cta-hero min-h-14 justify-center px-7 text-[16.5px]">{busy && <Spinner />}{children}</button>
);

/* 1. Sign in --------------------------------------------------------------------------------------------------------- */
function SignIn() {
  const session = useSession();
  return (
    <Panel eyebrow="Step 1 of 6" title="Sign in to start" lead="Your profile belongs to your wallet. The same wallet creates your coin at the end, which is why pump.fun pays the creator fees to you.">
      <div className="flex flex-wrap items-center gap-3">
        <Primary onClick={() => session.openConnect(true)}><Wallet className="size-5" />Sign in</Primary>
        <p className="flex items-center gap-2 text-[14px] font-semibold text-ink/75"><ShieldCheck className="size-4 text-up" />A free signature. It never moves funds.</p>
      </div>
    </Panel>
  );
}

/* 2. Consent --------------------------------------------------------------------------------------------------------- */
const CONSENTS = [
  { id: 'adult', title: 'I am 18 or older.', line: 'PeoplePad is for adults only.' },
  { id: 'self', title: 'This is me.', line: 'I am scanning my own face and body, not anyone else.' },
  { id: 'likeness', title: 'Make and show my likeness.', line: 'PeoplePad may create images and a 3D model of me from my photos and show them on my public page and coin. I can withdraw them later.' },
] as const;
function Consent({ onSaved }: { onSaved: (p: PersonDraft) => void }) {
  const [checked, setChecked] = useState<Record<string, boolean>>({}); const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const all = CONSENTS.every(c => checked[c.id]);
  const save = async () => { setBusy(true); setError(null); try { onSaved(await api<PersonDraft>('/me/person/consent', { body: { adult: true, self: true, likeness: true } })); } catch (e) { setError(errorText(e)); } finally { setBusy(false); } };
  return (
    <Panel eyebrow="Step 2 of 6" title="Before the camera opens" lead="Three things to confirm. It takes ten seconds.">
      <ul className="grid gap-3">
        {CONSENTS.map(c => (
          <li key={c.id}>
            <label className={cn('press flex cursor-pointer items-start gap-4 rounded-[22px] p-4 transition-shadow', checked[c.id] ? 'raised' : 'border border-line')}>
              <input type="checkbox" className="peer sr-only" checked={!!checked[c.id]} onChange={e => setChecked(v => ({ ...v, [c.id]: e.target.checked }))} />
              <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full transition-all duration-300 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink', checked[c.id] ? 'scale-100 bg-up text-white' : 'sunk text-transparent')}><Check className="size-4" strokeWidth={3.5} /></span>
              <span><span className="block text-[17px] font-bold">{c.title}</span><span className="mt-1 block text-[14.5px] font-medium leading-relaxed text-ink/75">{c.line}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <ErrorNote className="mt-4">{error}</ErrorNote>
      <div className="mt-7"><Primary onClick={() => void save()} disabled={!all} busy={busy}>I agree, open the camera<ArrowRight className="size-5 opacity-70" /></Primary></div>
    </Panel>
  );
}

/* 3. Scan ------------------------------------------------------------------------------------------------------------ */
function Scan({ person, onSaved, onNext }: { person: PersonDraft; onSaved: (p: PersonDraft) => void; onNext: () => void }) {
  const [view, setView] = useState<PhotoView>(person.photos.face ? 'body' : 'face'); const [busy, setBusy] = useState<boolean>(false); const toast = useToast();
  const upload = useCallback(async (blob: Blob, source: 'camera' | 'upload') => {
    setBusy(true);
    try { const next = await api<PersonDraft>(`/me/person/photos/${view}`, { method: 'PUT', bytes: blob, headers: { 'x-source': source } }); onSaved(next); toast(view === 'face' ? 'Face photo saved' : 'Full-body photo saved'); if (view === 'face' && !next.photos.body) setView('body'); }
    finally { setBusy(false); }
  }, [view, onSaved, toast]);
  // A photo picked on the home page is sent here once, as the face photo, after sign-in and consent.
  const taken = useRef<boolean>(false);
  useEffect(() => { if (taken.current) return; taken.current = true; const held = takePhoto(); if (held && !person.photos.face) void upload(held, 'upload').catch(e => toast(errorText(e))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Panel eyebrow="Step 3 of 6" title="Scan yourself" lead="One face photo is all you need. A full-body shot makes your 3D double and cartoon closer to the real you.">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)]">
        <div>
          <Seg label="Which photo" className="mb-4" value={view} onChange={setView} options={[{ id: 'face', label: <span className="flex items-center gap-2">{person.photos.face && <Check className="size-3.5 text-up" strokeWidth={3.5} />}Face</span> }, { id: 'body', label: <span className="flex items-center gap-2">{person.photos.body && <Check className="size-3.5 text-up" strokeWidth={3.5} />}Full body</span> }]} />
          <Capture key={view} view={view} existing={person.photos[view]?.url} busy={busy} onPhoto={upload} />
        </div>
        <div className="lg:pt-14">
          <ul className="grid gap-3.5 text-[15px] font-semibold text-ink/75">
            {['Your photo is checked for one adult, clothed, live person.', 'Location and camera data are stripped before it is stored.', 'Source photos are private and deleted once your page is live.'].map(t => <li key={t} className="flex gap-3"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-up" />{t}</li>)}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Primary onClick={onNext} disabled={!person.photos.face}>{person.photos.body ? 'Create my set' : 'Continue'}<ArrowRight className="size-5 opacity-70" /></Primary>
            {person.photos.face && !person.photos.body && <span className="text-[14px] font-semibold text-ink/75">Full body is optional.</span>}
          </div>
        </div>
      </div>
    </Panel>
  );
}

/** The 3D double: start a build, watch it assemble, then spin the result. Used while creating and again after launch. */
function ModelBuilder({ person, onSaved, className }: { person: PersonDraft; onSaved: (p: PersonDraft) => void; className?: string }) {
  const providers = useSession().status?.providers; const [modelBusy, setModelBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const model = person.model; const building = model?.state === 'queued' || model?.state === 'generating';
  const source: MediaKind | null = person.media.body ? 'body' : person.media.cartoon ? 'cartoon' : person.media.portrait ? 'portrait' : null;
  const build = async () => { if (!source) return; setModelBusy(true); setError(null); try { onSaved(await api<PersonDraft>('/me/person/model', { body: { source } })); } catch (e) { setError(errorText(e)); } finally { setModelBusy(false); } };
  // Poll the build while it runs.
  const saved = useRef(onSaved); saved.current = onSaved;
  useEffect(() => { if (!building) return; const t = window.setInterval(() => { void api<PersonDraft>('/me/person/model').then(p => saved.current(p)).catch(() => undefined); }, 2500); return () => window.clearInterval(t); }, [building]);
  return (
    <div className={cn('raised grid overflow-hidden rounded-[22px] p-1.5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]', className)}>
        <div className="relative h-[320px] overflow-hidden rounded-[20px] md:h-[380px]">
          {model?.state === 'ready' && model.url ? <Suspense fallback={<div className="mirror absolute inset-0" />}><Viewer src={model.url} className="absolute inset-0" label={model.url.includes('human-v1') ? 'Sample model' : '3D double'} /></Suspense> : (
            <div className="mirror absolute inset-0">
              <PointCloud src={asset('models/human.json')} mode={!building ? 'noise' : (model?.progress ?? 0) < 12 ? 'swirl' : (model?.progress ?? 0) > 88 ? 'scan' : 'assemble'} progress={building ? Math.min(1, (model?.progress ?? 0) / 88) : undefined} className="absolute inset-0 size-full" size={1.8} speed={building ? 0.7 : 0.25} />
              {building && <i className="scanline" style={{ animation: 'scan-down 2.2s cubic-bezier(.65,0,.35,1) infinite' }} />}
              <div className="viewfinder pointer-events-none absolute inset-4 !text-ink/60"><span /><span /><span /><span /></div>
              {source && person.media[source] && <img src={person.media[source]!.url} alt="" className="absolute bottom-4 left-4 size-16 rounded-[14px] object-cover shadow-pop ring-2 ring-white" />}
              {building && <span className="lg-dark tnum absolute left-4 top-4 flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-bold"><i className="live-dot size-1.5 rounded-full bg-[#3DDC97]" />{(model?.progress ?? 0) < 12 ? 'Reading depth' : (model?.progress ?? 0) < 60 ? 'Building mesh' : (model?.progress ?? 0) < 88 ? 'Painting texture' : 'Final pass'} · {model?.progress ?? 0}%</span>}
            </div>
          )}
        </div>
        <div className="flex flex-col justify-center p-5 sm:p-7">
          <p className="lab"><Box className="size-4" />3D double</p>
          <h2 className="display mt-3 text-[28px]">{model?.state === 'ready' ? 'Your double is ready.' : building ? 'Building your double' : 'Build your 3D double'}</h2>
          {building ? (
            <>
              <div className="track live mt-5"><span style={{ width: `${Math.max(4, model?.progress ?? 0)}%` }} /></div>
              <p className="mt-3 text-[14.5px] font-medium text-ink/75"><span className="tnum font-bold text-ink">{model?.progress ?? 0}%</span> · This takes a couple of minutes. You can keep going and it will finish on its own.</p>
            </>
          ) : (
            <>
              <p className="mt-3 text-[15px] font-medium leading-relaxed text-ink/75">{model?.state === 'ready' ? 'Drag to turn it. It shows on your page next to your coin.' : model?.state === 'failed' ? model.error : source ? `Built from your ${MEDIA_LABEL[source].title.toLowerCase()} image. You get ${model ? model.attemptsLeft : 3} builds.` : 'Generate an image first.'}</p>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => void build()} disabled={!source || modelBusy || !providers?.mesh || (model ? model.attemptsLeft <= 0 : false)} className="press btn min-h-12 px-5 text-[14.5px]">{modelBusy ? <Spinner /> : <Box className="size-4" />}{model?.state === 'ready' ? 'Rebuild' : 'Build it'}</button>
                {!providers?.mesh && <span className="text-[13.5px] font-semibold text-ink/75">The 3D engine is not connected yet.</span>}
              </div>
              <ErrorNote className="mt-4">{error}</ErrorNote>
            </>
          )}
        </div>
      </div>
  );
}

/* 4. Create ---------------------------------------------------------------------------------------------------------- */
function Create({ person, onSaved, onNext }: { person: PersonDraft; onSaved: (p: PersonDraft) => void; onNext: () => void }) {
  const session = useSession(); const [busy, setBusy] = useState<MediaKind | 'all' | null>(null); const [error, setError] = useState<string | null>(null);
  const model = person.model;
  const make = useCallback(async (kind: MediaKind): Promise<boolean> => { try { onSaved(await api<PersonDraft>(`/me/person/media/${kind}`, { method: 'POST', body: {} })); return true; } catch (e) { setError(errorText(e)); return false; } }, [onSaved]);
  const one = async (kind: MediaKind) => { setBusy(kind); setError(null); await make(kind); setBusy(null); };
  const all = async () => { setBusy('all'); setError(null); for (const k of MEDIA_KINDS) { if (!await make(k)) break; } setBusy(null); };
  const any = MEDIA_KINDS.some(k => person.media[k]); const missing = MEDIA_KINDS.filter(k => !person.media[k]);
  const providers = session.status?.providers;

  return (
    <Panel eyebrow="Step 4 of 6" title="Become four of you" lead="Your photos become a portrait, a full-body shot and a cartoon. Then the full-body shot is built into a 3D double.">
      {!any && (
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Primary onClick={() => void all()} busy={busy === 'all'} disabled={!providers?.images}><Sparkles className="size-5" />Generate my set</Primary>
          {!providers?.images && <span className="text-[14px] font-semibold text-ink/75">The image engine is not connected yet.</span>}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {MEDIA_KINDS.map(k => {
          const m = person.media[k]; const working = busy === k || (busy === 'all' && !m && missing[0] === k);
          return (
            <figure key={k} className="raised overflow-hidden rounded-[22px] p-1.5">
              <div className="mirror relative aspect-[4/5] overflow-hidden rounded-[20px]">
                {m ? <img src={m.url} alt={`Your ${MEDIA_LABEL[k].title.toLowerCase()}`} className="card-pop absolute inset-0 size-full object-cover" /> : <div className={cn('absolute inset-0', working ? 'skeleton' : 'mirror')} />}
                {working && <><div className="sweep-line" aria-hidden /><span className="chip absolute left-3 top-3"><Spinner className="size-3" />Generating</span></>}
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-3">
                <span><span className="display block text-[19px]">{MEDIA_LABEL[k].title}</span></span>
                <button type="button" onClick={() => void one(k)} disabled={!!busy || !providers?.images} className="press btn-ghost min-h-10 px-3.5 text-[13px] disabled:opacity-40">{m ? <><RefreshCw className="size-3.5" />Redo</> : <><Sparkles className="size-3.5" />Make</>}</button>
              </figcaption>
            </figure>
          );
        })}
      </div>

      <ModelBuilder person={person} onSaved={onSaved} className="mt-4" />
      <ErrorNote className="mt-4">{error}</ErrorNote>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Primary onClick={onNext} disabled={!any || !!busy}>Set up my coin<ArrowRight className="size-5 opacity-70" /></Primary>
        {any && !model && <span className="text-[14px] font-semibold text-ink/75">The 3D double is optional and can be built after launch.</span>}
      </div>
    </Panel>
  );
}

/* 5. Coin ------------------------------------------------------------------------------------------------------------ */
function Coin({ person, onSaved, onNext }: { person: PersonDraft; onSaved: (p: PersonDraft) => void; onNext: () => void }) {
  const { status, me } = useSession();
  const [name, setName] = useState<string>(() => { if (person.displayName) return person.displayName; try { return sessionStorage.getItem(NAME_KEY) ?? me?.x?.name ?? ''; } catch { return ''; } });
  const [ticker, setTicker] = useState<string>(person.ticker); const [touched, setTouched] = useState<boolean>(!!person.ticker);
  const [bio, setBio] = useState<string>(person.bio); const [role, setRole] = useState<Role | null>(person.role); const [image, setImage] = useState<MediaKind>(person.media[person.coinImage] ? person.coinImage : MEDIA_KINDS.find(k => person.media[k]) ?? 'portrait');
  const canSplit = !!person.invitedBy?.wallet;
  const [mode, setMode] = useState<FeeMode>(person.fee.mode); const [bps, setBps] = useState<number>(person.fee.launcherBps || 1000);
  const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const shown = touched ? ticker : tickerOf(name); const platform = status?.platform.wallet ? status.platform.bps : 0;
  const valid = name.trim().length >= 2 && validTicker(shown);
  const save = async () => {
    setBusy(true); setError(null);
    try { onSaved(await api<PersonDraft>('/me/person', { method: 'PATCH', body: { displayName: name.trim(), ticker: shown, bio: bio.trim(), role, coinImage: image, fee: { mode, launcherBps: mode === 'split' ? bps : 0 } } })); try { sessionStorage.setItem(COIN_KEY, '1'); } catch { /* ignore */ } onNext(); }
    catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Panel eyebrow="Step 5 of 6" title="Set up your coin" lead="This is what shows on pump.fun and on your page. The name and ticker cannot be changed after launch.">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
        <div className="grid content-start gap-5">
          <div className="field"><label htmlFor="pp-name">Name</label><input id="pp-name" value={name} onChange={e => setName(e.target.value)} maxLength={40} placeholder="Your name" autoComplete="name" /></div>
          <div className="field">
            <label htmlFor="pp-ticker">Ticker</label>
            <div className="relative"><span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[17px] font-bold text-ink/65">$</span><input id="pp-ticker" value={shown} onChange={e => { setTouched(true); setTicker(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)); }} className="w-full !pl-8 !font-bold" autoCapitalize="characters" autoCorrect="off" spellCheck={false} /></div>
            <p className="text-[13px] font-medium text-ink/75">2 to 10 letters or numbers.</p>
          </div>
          <div className="field"><label htmlFor="pp-bio">One line about you <span className="font-medium text-ink/65">(optional)</span></label><textarea id="pp-bio" value={bio} onChange={e => setBio(e.target.value)} maxLength={280} rows={3} placeholder="What should holders know?" /><p className="tnum text-right text-[12px] font-bold text-ink/65">{bio.length}/280</p></div>
          <fieldset>
            <legend className="text-sm font-semibold">What are you known for? <span className="font-medium text-ink/65">(optional)</span></legend>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {ROLES.map(r => <button key={r.id} type="button" onClick={() => setRole(role === r.id ? null : r.id)} aria-pressed={role === r.id} className={cn('press min-h-10 rounded-full px-4 text-[14.5px] font-semibold transition-colors', role === r.id ? 'bg-ink text-white' : 'bg-mist hover:bg-fog')}>{r.label}</button>)}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold">Coin picture</legend>
            <div className="mt-2.5 flex gap-3">
              {MEDIA_KINDS.filter(k => person.media[k]).map(k => (
                <button key={k} type="button" onClick={() => setImage(k)} aria-pressed={image === k} aria-label={`Use the ${MEDIA_LABEL[k].title.toLowerCase()} image`} className={cn('press relative size-[84px] overflow-hidden rounded-[22px] transition-shadow', image === k ? 'shadow-[0_0_0_2px_#fff,0_0_0_4px_#0B0B0C]' : 'opacity-70 shadow-[0_0_0_1px_rgba(12,13,16,.14)] hover:opacity-100')}>
                  <img src={person.media[k]!.url} alt="" className="size-full object-cover" />
                  {image === k && <span className="absolute bottom-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-up text-white"><Check className="size-3" strokeWidth={4} /></span>}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
        <div className="grid content-start gap-5">
          <div>
            <p className="text-sm font-semibold">Where creator fees go</p>
            <Seg label="Where creator fees go" className="mt-2.5" value={mode} onChange={setMode} options={[{ id: 'self', label: 'To me' }, ...(canSplit ? [{ id: 'split' as const, label: 'Share' }] : []), { id: 'cashback', label: 'Cashback to traders' }]} />
          </div>
          <div className="sunk rounded-[24px] p-4 sm:p-5">
            <FeeFlow shares={feeShares(mode, bps, platform, canSplit)} />
            {mode === 'split' && canSplit && (
              <div className="mt-5">
                <label className="flex items-center justify-between text-[14px]"><span>Share with {person.invitedBy?.name}</span><span className="tnum font-bold">{pct(bps)}</span></label>
                <input type="range" min={100} max={MAX_LAUNCHER_BPS} step={100} value={bps} onChange={e => setBps(Number(e.target.value))} className="mt-3 w-full !rounded-full !p-0 accent-[#0C0D10]" aria-label="Inviter share" />
              </div>
            )}
          </div>
          <p className="text-[13.5px] font-medium leading-relaxed text-ink/75">
            {mode === 'cashback' ? 'Cashback is fixed at launch and cannot be changed later. You will not receive creator fees.' : platform || mode === 'split' ? 'After launch you sign one more transaction that writes this split into pump.fun. Until then, all creator fees go to your wallet.' : 'pump.fun pays creator fees to the wallet that creates the coin. That is you.'}
          </p>
        </div>
      </div>
      <ErrorNote className="mt-5">{error}</ErrorNote>
      <div className="mt-7"><Primary onClick={() => void save()} disabled={!valid} busy={busy}>Review and launch<ArrowRight className="size-5 opacity-70" /></Primary></div>
    </Panel>
  );
}

/* 6. Launch ---------------------------------------------------------------------------------------------------------- */
type Phase = 'idle' | 'building' | 'signing' | 'confirming' | 'fees' | 'error';
/** Asks the server to confirm a signature, waiting while Solana catches up. */
async function confirmWithRetry(path: string, signature: string): Promise<PersonDraft> {
  for (let i = 0; ; i++) {
    try { return await api<PersonDraft>(path, { body: { signature } }); }
    catch (e) { if (errorCode(e) !== 'LAUNCH_NOT_CONFIRMED' || i >= 14) throw e; await wait(2500); }
  }
}
function Launch({ person, onSaved, onBack }: { person: PersonDraft; onSaved: (p: PersonDraft) => void; onBack: () => void }) {
  const session = useSession(); const { status, me } = session;
  const [buy, setBuy] = useState<string>('0'); const [phase, setPhase] = useState<Phase>('idle'); const [error, setError] = useState<string | null>(null);
  const [pendingSig, setPendingSig] = useState<string | null>(() => { try { return localStorage.getItem(SIG_KEY); } catch { return null; } });
  const amount = Number(buy); const amountOk = Number.isFinite(amount) && amount >= 0 && amount <= 20;
  const platform = status?.platform.wallet ? status.platform.bps : 0; const needsSplit = person.fee.mode !== 'cashback' && (platform > 0 || (person.fee.mode === 'split' && !!person.invitedBy?.wallet));

  const finish = async (signature: string) => {
    setPhase('confirming');
    const live = await confirmWithRetry('/me/person/launch/confirm', signature);
    try { localStorage.removeItem(SIG_KEY); } catch { /* ignore */ } setPendingSig(null);
    onSaved(live);
  };
  const launch = async () => {
    setError(null);
    try {
      if (!status?.preview) await session.ensureWallet();
      setPhase('building');
      const tx = await api<{ transaction: string | null; mint: string; preview: boolean }>('/me/person/launch', { body: { initialBuySol: amount } });
      let signature = 'preview';
      if (tx.transaction) { setPhase('signing'); signature = await sendTransaction(tx.transaction); try { localStorage.setItem(SIG_KEY, signature); } catch { /* ignore */ } setPendingSig(signature); }
      await finish(signature);
    } catch (e) { setPhase('error'); setError(/reject|denied|cancel/i.test(errorText(e)) ? 'You closed the wallet request. Nothing was sent.' : errorText(e)); }
  };
  const recheck = async () => { if (!pendingSig) return; setError(null); try { await finish(pendingSig); } catch (e) { setPhase('error'); setError(errorText(e)); } };
  const working = phase === 'building' || phase === 'signing' || phase === 'confirming';
  const [sponsoring, setSponsoring] = useState<boolean>(false);
  const sponsor = async () => { setSponsoring(true); setError(null); try { onSaved(await api<PersonDraft>('/me/person/sponsor', { body: {} })); } catch (e) { setError(errorText(e)); } finally { setSponsoring(false); } };
  const lines: { id: Phase; text: string }[] = [
    { id: 'building', text: 'pump.fun builds the create transaction' },
    { id: 'signing', text: 'Your wallet shows it and you approve' },
    { id: 'confirming', text: 'Solana confirms your coin' },
  ];
  const order: Phase[] = ['building', 'signing', 'confirming'];

  return (
    <Panel eyebrow="Step 6 of 6" title={`Launch $${person.ticker}`} lead="One transaction, signed by you. PeoplePad never touches your funds.">
      <div className="grid gap-8 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-12">
        <CoinStage person={person} />
        <div className="grid content-start gap-5">
          <ol className="grid gap-2.5">
            {lines.map((l, i) => {
              const at = order.indexOf(phase); const done = at > i; const active = at === i;
              return (
                <li key={l.id} className={cn('flex items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-[15px] font-bold transition-all duration-300', active ? 'raised' : 'sunk', !active && !done && 'text-ink/75')}>
                  <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold', done ? 'bg-up text-white' : active ? 'bg-ink text-white' : 'bg-white text-ink/75 shadow-[0_0_0_1px_rgba(12,13,16,.1)]')}>{done ? <Check className="size-3.5" strokeWidth={3.5} /> : active ? <Spinner className="size-3.5" /> : i + 1}</span>
                  {l.text}
                </li>
              );
            })}
            {needsSplit && <li className="sunk flex items-center gap-3.5 rounded-[18px] px-4 py-3.5 text-[15px] font-bold text-ink/75"><span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-bold text-ink/75 shadow-[0_0_0_1px_rgba(12,13,16,.1)]">4</span>Then you sign the fee split</li>}
          </ol>
          <div className="field max-w-[300px]">
            <label htmlFor="pp-buy">Buy some of your own coin at launch <span className="font-medium text-ink/65">(optional)</span></label>
            <div className="relative"><input id="pp-buy" inputMode="decimal" value={buy} onChange={e => setBuy(e.target.value.replace(/[^0-9.]/g, '').slice(0, 6))} disabled={working} className="w-full !pr-16 !font-bold" /><span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[14px] font-bold text-ink/65">SOL</span></div>
            <p className="text-[13px] font-medium text-ink/75">0 to 20 SOL. Creating a coin on pump.fun costs a small network fee.</p>
          </div>
          {person.sponsored ? (
            <p className="flex items-center gap-2.5 rounded-[18px] bg-[#E7F6EE] px-4 py-3.5 text-[15px] font-bold text-[#0A6B40]"><Check className="size-[18px] shrink-0" strokeWidth={3} />Covered by the PeoplePad treasury: {person.sponsored.sol} SOL {person.sponsored.signature ? 'sent to your wallet' : status?.preview ? '(simulated in this preview)' : 'on its way'}.</p>
          ) : status?.sponsor.enabled && me?.wallet && status.providers.launch ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[18px] bg-ink px-4 py-3.5 text-white">
              <span className="min-w-0 flex-1 text-[15px] font-bold">Launch for free<span className="block text-[13.5px] font-medium text-white/75">The treasury sends {status.sponsor.sol} SOL to your wallet to cover creating the coin. Once per person.</span></span>
              <button type="button" onClick={() => void sponsor()} disabled={sponsoring || working} className="press flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-[14.5px] font-bold text-ink disabled:opacity-50">{sponsoring ? <Spinner /> : <Landmark className="size-4" />}Have the treasury cover it</button>
            </div>
          ) : null}
          <ErrorNote>{error}</ErrorNote>
          {!me?.wallet ? (
            <div className="flex flex-wrap items-center gap-3"><Primary onClick={() => session.openConnect(true)}><Wallet className="size-5" />Add your wallet to launch</Primary></div>
          ) : !status?.providers.launch ? (
            <p className="sunk rounded-[18px] px-4 py-3.5 text-[15px] font-bold text-ink/65">Launches are not switched on yet. Your profile is saved and ready.</p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Primary onClick={() => void launch()} busy={working} disabled={!amountOk}>{working ? (phase === 'signing' ? 'Approve in your wallet' : phase === 'confirming' ? 'Confirming on Solana' : 'Preparing') : <>Launch ${person.ticker}<ArrowRight className="size-5 opacity-70" /></>}</Primary>
              {pendingSig && !working && <button type="button" onClick={() => void recheck()} className="press btn-ghost min-h-12 px-5 text-[14.5px]"><RefreshCw className="size-4" />Check my last launch</button>}
              {!working && <button type="button" onClick={onBack} className="press btn-ghost min-h-12 px-5 text-[14.5px]"><ArrowLeft className="size-4" />Edit</button>}
            </div>
          )}
          {status?.preview && <p className="text-[13.5px] font-semibold text-ink/75">Preview build: this launch is simulated and no transaction is sent.</p>}
        </div>
      </div>
    </Panel>
  );
}

/* Live --------------------------------------------------------------------------------------------------------------- */
function Live({ person, onSaved }: { person: PersonDraft; onSaved: (p: PersonDraft) => void }) {
  const session = useSession(); const coin = person.coin!; const [split, setSplit] = useState<{ needed: boolean; shareholders: Shareholder[] | null } | null>(null);
  const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  useEffect(() => { void api<{ needed: boolean; shareholders: Shareholder[] | null }>('/me/person/fees').then(setSplit).catch(() => undefined); }, [coin.sharingSignature, coin.sharing]);
  const url = `${window.location.origin}/p/${person.slug}`;
  const sign = async () => {
    setBusy(true); setError(null);
    try {
      if (!session.status?.preview) await session.ensureWallet();
      const tx = await api<{ transaction: string | null }>('/me/person/fees', { body: {} });
      const signature = tx.transaction ? await sendTransaction(tx.transaction) : 'preview';
      onSaved(await confirmWithRetry('/me/person/fees/confirm', signature));
    } catch (e) { setError(/reject|denied|cancel/i.test(errorText(e)) ? 'You closed the wallet request. Nothing was sent.' : errorText(e)); } finally { setBusy(false); }
  };
  return (
    <Liquid className="slide-in overflow-hidden rounded-[28px] p-5 sm:p-8 lg:p-10">
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:gap-12">
        <CoinStage person={person} live />
        <div>
          <p className="lab"><PartyPopper className="size-4" />{coin.preview ? 'Preview launch' : 'On Solana'}</p>
          <h1 className="display-wide mt-4 text-[44px] sm:text-[64px]">${person.ticker} is live.</h1>
          <p className="mt-4 max-w-xl text-[17px] font-medium leading-relaxed text-ink/75">{coin.preview ? 'This was a simulated launch on the preview build. Nothing was created on-chain.' : `${person.displayName}, you are tokenized. Share your page so people can find the real you.`}</p>
          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <CopyChip value={coin.mint} label="Contract address">CA {shortAddress(coin.mint, 6)}</CopyChip>
            {!coin.preview && <a href={`https://pump.fun/coin/${coin.mint}`} target="_blank" rel="noreferrer" className="press chip">pump.fun<ExternalLink className="size-3.5 opacity-55" /></a>}
          </div>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link to={`/p/${person.slug}`} className="press cta-hero min-h-14 px-7 text-[16.5px]">Open my page<ArrowRight className="size-5 opacity-70" /></Link>
            <a href={xIntent(`I just tokenized myself on PeoplePad. $${person.ticker}${coin.preview ? '' : `\n\nCA: ${coin.mint}`}`, url)} target="_blank" rel="noreferrer" className="press btn min-h-14 px-6 text-[15.5px]"><XLogo className="size-4" />Share on X</a>
          </div>
          {split?.needed && split.shareholders && (
            <div className="sunk mt-7 rounded-[24px] p-5">
              <p className="text-[16px] font-bold">One more signature: your fee split</p>
              <p className="mt-1.5 text-[14.5px] font-medium leading-relaxed text-ink/75">Right now all creator fees go to your wallet. Sign once to write the split you chose into pump.fun. It can only be set one time.</p>
              <ul className="mt-4 grid gap-1.5 text-[13px] font-bold">{split.shareholders.map(s => <li key={s.address} className="flex justify-between gap-4"><span className="text-ink/75">{s.address === session.me?.wallet ? 'You' : shortAddress(s.address, 5)}</span><span className="tnum">{pct(s.bps)}</span></li>)}</ul>
              <ErrorNote className="mt-4">{error}</ErrorNote>
              <button type="button" onClick={() => void sign()} disabled={busy} className="press btn mt-4 min-h-12 px-5 text-[14.5px]">{busy ? <Spinner /> : <Wallet className="size-4" />}Sign the fee split</button>
            </div>
          )}
          {coin.sharing && <p className="mt-6 flex items-center gap-2 text-[14.5px] font-bold text-up"><Check className="size-4" strokeWidth={3} />Fee split is set on-chain.</p>}
        </div>
      </div>
      <ModelBuilder person={person} onSaved={onSaved} className="mt-8" />
    </Liquid>
  );
}

/* Page --------------------------------------------------------------------------------------------------------------- */
export default function Tokenize() {
  const session = useSession(); const { me, loading, setPerson } = session; const person = me?.person ?? null;
  const [starting, setStarting] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const reached = useMemo(() => reachedStep(!!me, person), [me, person]);
  const reachedIndex = STEPS.findIndex(s => s.id === reached);
  const coinSaved = (() => { try { return sessionStorage.getItem(COIN_KEY) === '1'; } catch { return false; } })();
  // Where a fresh visit lands. A reload never skips the coin review.
  const landing: StepId = reached === 'launch' && !coinSaved ? 'coin' : reached;
  // Sign-in and consent finish by themselves. Every later step moves on only when the person presses its button, so
  // saving a face photo does not pull the camera away before they can add a full-body one.
  const [step, setStep] = useState<StepId | null>(null);
  useEffect(() => {
    if (loading) return;
    setStep(s => (s === null || s === 'signin' || s === 'consent' || STEPS.findIndex(x => x.id === s) > reachedIndex ? landing : s));
  }, [landing, loading, reachedIndex]);
  const current = step ?? landing;

  // A signed-in person with no draft gets one as soon as they land here.
  useEffect(() => {
    if (!me || person || starting || error) return;
    setStarting(true);
    void api<PersonDraft>('/me/person', { method: 'POST', body: {} }).then(setPerson).catch(e => setError(errorText(e))).finally(() => setStarting(false));
  }, [me, person, starting, error, setPerson]);

  const saved = useCallback((p: PersonDraft) => setPerson(p), [setPerson]);
  const go = (id: StepId) => { setStep(id); window.scrollTo({ top: 0 }); };
  const live = person?.state === 'live' && person.coin;

  return (
    <div className="page pb-10 pt-8 sm:pt-12">
      {!live && (
        <nav aria-label="Progress" className="no-scrollbar mb-6 overflow-x-auto">
          <ol className="sunk inline-flex min-w-full items-center gap-1 rounded-full p-1 sm:min-w-0">
            {STEPS.map((s, i) => {
              const done = i < reachedIndex; const active = s.id === current; const open = i <= reachedIndex && (s.id !== 'signin' || !me);
              return (
                <li key={s.id} className="flex-1 sm:flex-none">
                  <button type="button" disabled={!open} onClick={() => go(s.id)} aria-current={active ? 'step' : undefined} className={cn('press flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 py-2.5 text-[13px] font-bold transition-all duration-300 sm:px-4', active ? 'bg-white text-ink shadow-[0_0_0_1px_rgba(12,13,16,.1),0_8px_16px_-10px_rgba(20,24,40,.5)]' : done ? 'text-ink/75' : 'text-ink/65')}>
                    <span className={cn('flex size-5 items-center justify-center rounded-full text-[12px] font-bold', done ? 'bg-up text-white' : active ? 'bg-ink text-white' : 'bg-ink/10')}>{done ? <Check className="size-3" strokeWidth={4} /> : i + 1}</span>
                    <span className={cn(!active && 'hidden sm:inline')}>{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      {loading || starting ? (
        <Liquid className="flex min-h-[320px] items-center justify-center rounded-[28px]"><span role="status" className="eyebrow flex items-center gap-2.5 text-ink/75"><Spinner />Loading your profile</span></Liquid>
      ) : error ? (
        <Liquid className="rounded-[28px] p-8"><ErrorNote>{error}</ErrorNote><button type="button" onClick={() => setError(null)} className="press btn mt-4 min-h-11 px-5 text-[14px]">Try again</button></Liquid>
      ) : !me || !person ? <SignIn />
        : live ? <Live person={person} onSaved={saved} />
        : current === 'consent' ? <Consent onSaved={saved} />
        : current === 'scan' ? <Scan person={person} onSaved={saved} onNext={() => go('create')} />
        : current === 'create' ? <Create person={person} onSaved={saved} onNext={() => go('coin')} />
        : current === 'coin' ? <Coin person={person} onSaved={saved} onNext={() => go('launch')} />
        : current === 'launch' ? <Launch person={person} onSaved={saved} onBack={() => go('coin')} />
        : <SignIn />}
      {person && !live && person.relationship === 'invited' && person.invitedBy && <p className="mt-4 px-2 text-[14px] font-semibold text-ink/75">You were invited by {person.invitedBy.name}. This profile is yours, and so is the choice to launch.</p>}
    </div>
  );
}

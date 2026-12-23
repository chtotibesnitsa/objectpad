import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, RefreshCw, SwitchCamera, Triangle } from 'lucide-react';
import { checkFrame } from '@/lib/frameCheck';
import { PT, useArScan, viewMatches, type ArFrame } from '@/lib/arScan';
import { ArOverlay } from '@/three/ArOverlay';
import { cn } from '@/lib/utils';
import { FRAMED, useSrc } from '@/lib/asset';
import type { PhotoView } from '@shared/types';
import { Spinner } from './ui';

const MIN_SIDE = 720; const MAX_PIXELS = 4_000_000; const HOLD_MS = 800;

/** Draws any image source into a JPEG the server accepts: at least 720 px on the short side, at most 4 MP. EXIF is dropped. */
async function toJpeg(source: CanvasImageSource, w: number, h: number, mirror = false): Promise<Blob> {
  let scale = Math.max(1, MIN_SIDE / Math.min(w, h)); if (w * h * scale * scale > MAX_PIXELS) scale = Math.sqrt(MAX_PIXELS / (w * h));
  const canvas = document.createElement('canvas'); canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('This browser cannot process photos.');
  if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Could not encode the photo.'))), 'image/jpeg', 0.9));
}
async function fileToJpeg(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.decoding = 'async'; img.src = url;
    await img.decode().catch(() => { throw new Error('That photo format cannot be opened here. Try a JPEG or PNG, or use the camera.'); });
    return await toJpeg(img, img.naturalWidth, img.naturalHeight);
  } finally { URL.revokeObjectURL(url); }
}

/** True when the pose tracker sees the nose and both ankles, so the photo is head to toe. */
function headToToe(f: ArFrame): boolean {
  const p = f.points; if (f.kind !== 'body' || !p) return false;
  const seen = (i: number): boolean => (p[i * PT + 3] ?? 0) > 0.5;
  return seen(0) && seen(27) && seen(28);
}

type Cam = 'off' | 'starting' | 'on' | 'denied' | 'none';
const COPY: Record<PhotoView, { title: string; idle: string; guide: string }> = {
  face: { title: 'Face', idle: 'Look straight at the camera, in even light. No hat or sunglasses.', guide: 'Face the camera and hold still' },
  body: { title: 'Full body', idle: 'Stand back until you fit head to toe. Prop the phone up or ask someone to hold it.', guide: 'Step back until your whole body fits' },
};

/**
 * Live capture for one photo. The camera opens only after a tap. An on-device tracker draws green triangles over the
 * face or body, and the shutter fires by itself once the pose is right, sharp and well lit. Upload is the other route.
 */
export function Capture({ view, existing: existingUrl, busy, onPhoto }: { view: PhotoView; existing?: string; busy: boolean; onPhoto: (blob: Blob, source: 'camera' | 'upload') => Promise<void> }) {
  const copy = COPY[view]; const existing = useSrc(existingUrl);
  const [cam, setCam] = useState<Cam>('off'); const [facing, setFacing] = useState<'user' | 'environment'>(view === 'face' ? 'user' : 'environment');
  const [live, setLive] = useState<{ light: 'dark' | 'bright' | 'ok'; sharp: boolean } | null>(null);
  const [hold, setHold] = useState<number>(0); const [flash, setFlash] = useState<boolean>(false); const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement | null>(null); const stream = useRef<MediaStream | null>(null); const file = useRef<HTMLInputElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null); const [box, setBox] = useState<{ w: number; h: number }>({ w: 320, h: 420 });
  const ar = useArScan(cam === 'on' ? view : null, video);

  useEffect(() => { const el = stage.current; if (!el) return; const ro = new ResizeObserver(() => setBox({ w: Math.max(1, el.clientWidth), h: Math.max(1, el.clientHeight) })); ro.observe(el); return () => ro.disconnect(); }, []);
  const stop = useCallback(() => { stream.current?.getTracks().forEach(t => t.stop()); stream.current = null; setCam(c => (c === 'on' || c === 'starting' ? 'off' : c)); setLive(null); }, []);
  useEffect(() => () => { stream.current?.getTracks().forEach(t => t.stop()); }, []);

  const start = useCallback(async (face: 'user' | 'environment') => {
    setError(null); if (!navigator.mediaDevices?.getUserMedia) { setCam('none'); return; }
    stream.current?.getTracks().forEach(t => t.stop()); setCam('starting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: face, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
      stream.current = s; setCam('on');
      requestAnimationFrame(() => { const v = video.current; if (v) { v.srcObject = s; void v.play().catch(() => undefined); } });
    } catch (e) { const name = e instanceof DOMException ? e.name : ''; setCam(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'none'); }
  }, []);

  // Light and focus from real pixels, a few times a second.
  useEffect(() => {
    if (cam !== 'on') return;
    const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 96; const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const t = window.setInterval(() => { const v = video.current; if (!ctx || !v || v.readyState < 2) return; ctx.drawImage(v, 0, 0, 128, 96); const r = checkFrame(ctx.getImageData(0, 0, 128, 96).data, 128, 96); setLive({ light: r.light, sharp: r.sharp }); }, 350);
    return () => window.clearInterval(t);
  }, [cam]);

  const send = useCallback(async (blob: Blob, source: 'camera' | 'upload') => {
    setError(null);
    try { await onPhoto(blob, source); if ('vibrate' in navigator) navigator.vibrate?.(18); stop(); }
    catch (e) { setError(e instanceof Error ? e.message : 'That photo could not be used.'); }
  }, [onPhoto, stop]);

  const shooting = useRef<boolean>(false);
  const shoot = useCallback(async () => {
    const v = video.current; if (!v || !v.videoWidth || shooting.current) return;
    shooting.current = true; setFlash(true); window.setTimeout(() => setFlash(false), 500);
    try { await send(await toJpeg(v, v.videoWidth, v.videoHeight), 'camera'); } finally { shooting.current = false; }
  }, [send]);

  // Auto-shutter: the tracked pose must be right, lit and sharp for HOLD_MS.
  const since = useRef<number | null>(null);
  useEffect(() => {
    const reset = () => { since.current = null; setHold(h => (h === 0 ? h : 0)); };
    const good = live?.light === 'ok' && live.sharp; const yaw = ar.info.yaw;
    const posed = ar.status === 'ready' && ar.info.found && yaw !== null && viewMatches(view === 'face' ? 'front' : 'body_front', yaw, false) && (view === 'face' || headToToe(ar.frame.current));
    if (cam !== 'on' || busy || shooting.current || !good || !posed) { reset(); return; }
    const now = performance.now(); since.current ??= now;
    const progress = Math.min(1, (now - since.current) / HOLD_MS); setHold(progress);
    if (progress >= 1) { reset(); void shoot(); }
  }, [ar.status, ar.info, cam, busy, live, view, shoot]);

  const pick = async (f: File | undefined) => { if (!f) return; try { await send(await fileToJpeg(f), 'upload'); } catch (e) { setError(e instanceof Error ? e.message : 'That photo could not be used.'); } };
  const hint = cam !== 'on' ? null : !live ? 'Starting' : live.light === 'dark' ? 'Too dark. Face a window or a lamp' : live.light === 'bright' ? 'Too bright. Step out of direct light' : !live.sharp ? 'Hold still' : ar.status === 'ready' && !ar.info.found ? copy.guide : hold > 0 ? 'Hold it' : copy.guide;
  const mirror = facing === 'user';

  return (
    <div>
      <div ref={stage} className={cn('cam-stage relative mx-auto w-full overflow-hidden rounded-[24px] shadow-[0_0_0_1.5px_#fff,0_0_0_2.5px_rgba(12,13,16,.14),0_40px_70px_-36px_rgba(20,24,40,.6)]', view === 'face' ? 'aspect-[4/5] max-w-[460px]' : 'aspect-[3/4] max-w-[460px]')}>
        {cam === 'on' || cam === 'starting' ? (
          <>
            <video ref={video} playsInline muted autoPlay className={cn('absolute inset-0 size-full object-cover', mirror && '-scale-x-100')} />
            <ArOverlay frame={ar.frame} mirror={mirror} width={box.w} height={box.h} />
            <div className="viewfinder pointer-events-none absolute inset-5"><span /><span /><span /><span /></div>
            {flash && <div className="flash-pop pointer-events-none absolute inset-0 bg-white" />}
            <div className="absolute inset-x-0 top-4 flex justify-center px-4">
              <span className="flex items-center gap-2 rounded-full bg-black/55 px-3.5 py-2 text-[13px] font-bold text-white backdrop-blur">
                <i className={cn('size-2 rounded-full', hold > 0 ? 'pulse-dot bg-[#2EE584]' : live?.light === 'ok' && live.sharp ? 'bg-[#2EE584]' : 'bg-[#F5B83D]')} />{hint}
              </span>
            </div>
            <div className="absolute inset-x-0 bottom-5 flex items-center justify-center gap-5">
              <button type="button" onClick={() => { const next = facing === 'user' ? 'environment' : 'user'; setFacing(next); void start(next); }} aria-label="Switch camera" className="press flex size-12 items-center justify-center rounded-full bg-black/50 text-white backdrop-blur"><SwitchCamera className="size-5" /></button>
              <button type="button" onClick={() => void shoot()} disabled={busy || cam !== 'on'} aria-label="Take the photo" className="press relative flex size-[76px] items-center justify-center rounded-full bg-white/20 backdrop-blur">
                <svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90"><circle cx="38" cy="38" r="35" fill="none" stroke="rgba(255,255,255,.5)" strokeWidth="3" /><circle cx="38" cy="38" r="35" fill="none" stroke="#2EE584" strokeWidth="3.5" strokeLinecap="round" strokeDasharray={220} strokeDashoffset={220 * (1 - hold)} /></svg>
                <span className="flex size-[58px] items-center justify-center rounded-full bg-white text-ink">{busy ? <Spinner className="size-5" /> : <Camera className="size-6" />}</span>
              </button>
              <button type="button" onClick={stop} aria-label="Close camera" className="press flex h-12 items-center justify-center rounded-full bg-black/50 px-4 text-[13px] font-bold text-white backdrop-blur">Close</button>
            </div>
            <span className="absolute bottom-[104px] left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap text-[12px] font-bold text-white/70"><Triangle className="size-3 text-[#2EE584]" />{ar.status === 'loading' ? 'Loading tracker' : ar.status === 'ready' ? `${ar.info.label || 'Tracking'} · on device` : ar.status === 'error' ? 'Tracker off · use the button' : 'Tracker'}</span>
          </>
        ) : existing ? (
          <>
            <img src={existing} alt={`Your ${copy.title.toLowerCase()} photo`} className="absolute inset-0 size-full object-cover" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 to-transparent p-4 pt-16">
              <span className="flex items-center gap-2 text-[14px] font-bold text-white"><i className="size-2 rounded-full bg-[#2EE584]" />{copy.title} photo saved</span>
              <button type="button" onClick={() => void start(facing)} disabled={busy} className="press flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[13px] font-bold text-ink"><RefreshCw className="size-4" />Retake</button>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-8 text-center text-white">
            <div className="viewfinder pointer-events-none absolute inset-5 !text-white/75"><span /><span /><span /><span /></div>
            <div className="sweep-line !left-[12%] !right-[12%]" aria-hidden />
            <span className="flex size-16 items-center justify-center rounded-full bg-white/10 shadow-[inset_0_0_0_1.5px_rgba(255,255,255,.25)]"><Camera className="size-7" /></span>
            <p className="max-w-[280px] text-[15px] font-medium leading-relaxed text-white/75">{FRAMED ? 'This embedded preview cannot open a camera. Upload a photo here. On the site itself the camera tracks your face and takes the shot.' : cam === 'denied' ? 'Camera access is blocked for this site. Allow it in your browser settings, or upload a photo.' : cam === 'none' ? 'No camera was found on this device. Upload a photo instead.' : copy.idle}</p>
            {FRAMED
              ? <button type="button" onClick={() => file.current?.click()} disabled={busy} className="press flex min-h-12 items-center gap-2.5 rounded-full bg-white px-6 text-[15px] font-bold text-ink"><ImagePlus className="size-4" />Upload a photo</button>
              : <button type="button" onClick={() => void start(facing)} disabled={busy} className="press flex min-h-12 items-center gap-2.5 rounded-full bg-white px-6 text-[15px] font-bold text-ink"><Camera className="size-4" />Open camera</button>}
          </div>
        )}
        {busy && cam !== 'on' && <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-[14px] font-bold text-white backdrop-blur-sm"><Spinner className="mr-2.5" />Checking your photo</div>}
      </div>
      <div className="mx-auto mt-4 flex max-w-[460px] flex-wrap items-center justify-between gap-3">
        {FRAMED ? <span /> : <button type="button" onClick={() => file.current?.click()} disabled={busy} className="press btn-ghost min-h-11 px-4 text-[14px]"><ImagePlus className="size-4" />Upload a photo instead</button>}
        <span className="text-[12.5px] font-bold text-ink/65">Location data is removed</span>
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {error && <p role="alert" className="slide-in mx-auto mt-3 max-w-[460px] rounded-2xl bg-down/10 px-4 py-3 text-[14px] font-semibold text-[#B4232A] shadow-[inset_0_0_0_1px_rgba(229,72,77,.25)]">{error}</p>}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff } from 'lucide-react';
import { useInView } from '@/hooks/use-in-view';
import { usePreferences } from '@/hooks/use-preferences';
import { IS_TOUCH } from '@/lib/perf';
import { cn } from '@/lib/utils';

/**
 * The scan sequence: a face is read into points, the points take depth and turn as a 3D head, and the head folds into
 * a coin. It runs on an example photo, on a photo the visitor picked, or on their own camera. Everything is drawn on a
 * 2D canvas on this device; no frame leaves it.
 */
const PHASES = [
  { id: 'capture', label: 'Scan', ms: 2600 },
  { id: 'points', label: 'Points', ms: 1700 },
  { id: 'mesh', label: '3D', ms: 4800 },
  { id: 'coin', label: 'Coin', ms: 4400 },
] as const;
const TOTAL = PHASES.reduce((n, p) => n + p.ms, 0);
const INK = '#0B0B0C'; const SIGNAL = '#FF4A1C'; const PAPER = '#F5F5F3';
const COLS = IS_TOUCH ? 58 : 84; const ROWS = Math.round(COLS * 1.25);
const ease = (t: number): number => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const hash = (n: number): number => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

interface Field { lum: Float32Array; mask: Float32Array; depth: Float32Array }
type Source = HTMLImageElement | HTMLVideoElement;

/** Reads the source into a small grid: brightness, an oval mask around the face, and a depth guess (an egg shape plus brightness). */
function sample(source: Source, scratch: CanvasRenderingContext2D, field: Field, mirror: boolean): boolean {
  const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth; const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  if (!sw || !sh) return false;
  const want = COLS / ROWS; let cw = sw; let ch = sw / want; if (ch > sh) { ch = sh; cw = sh * want; }
  // Faces sit a little above the middle of a portrait, so the crop leans up.
  const sx = (sw - cw) / 2; const sy = Math.max(0, (sh - ch) * 0.32);
  scratch.save(); if (mirror) { scratch.translate(COLS, 0); scratch.scale(-1, 1); }
  scratch.drawImage(source, sx, sy, cw, ch, 0, 0, COLS, ROWS); scratch.restore();
  let data: Uint8ClampedArray; try { data = scratch.getImageData(0, 0, COLS, ROWS).data; } catch { return false; }
  let lo = 1; let hi = 0;
  for (let i = 0; i < COLS * ROWS; i++) { const l = (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255; field.lum[i] = l; if (field.mask[i] > 0.5) { if (l < lo) lo = l; if (l > hi) hi = l; } }
  const span = Math.max(0.12, hi - lo);
  for (let i = 0; i < COLS * ROWS; i++) { const l = Math.min(1, Math.max(0, (field.lum[i] - lo) / span)); field.lum[i] = l; field.depth[i] = shape[i] * 0.78 + l * 0.22 * field.mask[i]; }
  return true;
}
/** The egg: how far each cell of the oval bulges toward the viewer, before brightness adds detail. */
const shape = new Float32Array(COLS * ROWS);
function makeField(): Field {
  const mask = new Float32Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const u = ((i + 0.5) / COLS - 0.5) * 2; const v = ((j + 0.5) / ROWS - 0.5) * 2; const r = Math.hypot(u, v);
    mask[j * COLS + i] = 1 - ease((r - 0.86) / 0.12); shape[j * COLS + i] = Math.sqrt(Math.max(0, 1 - u * u - v * v));
  }
  return { lum: new Float32Array(COLS * ROWS).fill(0.5), mask, depth: new Float32Array(COLS * ROWS) };
}

export function Sequence({ examples, photo, ticker, canUseCamera = true, className, onLive }: {
  /** Example photos the sequence loops through until the visitor gives it their own face. */
  examples: string[];
  /** A photo the visitor picked. It takes over from the examples. */
  photo?: string | null;
  ticker: string; canUseCamera?: boolean; className?: string; onLive?: (live: boolean) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null); const canvas = useRef<HTMLCanvasElement>(null); const video = useRef<HTMLVideoElement | null>(null);
  const bars = useRef<(HTMLElement | null)[]>([]); const labels = useRef<(HTMLElement | null)[]>([]); const read = useRef<HTMLSpanElement>(null);
  const visible = useInView(wrap, '0px'); const { reducedMotion } = usePreferences();
  const [live, setLive] = useState<boolean>(false); const [cameraError, setCameraError] = useState<string | null>(null);
  const state = useRef({ ticker, photo: photo ?? null, live }); state.current = { ticker, photo: photo ?? null, live };

  const stop = useCallback(() => { const v = video.current; if (v?.srcObject) { (v.srcObject as MediaStream).getTracks().forEach(t => t.stop()); v.srcObject = null; } setLive(false); onLive?.(false); }, [onLive]);
  const start = useCallback(async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 800 } }, audio: false });
      const v = video.current ?? document.createElement('video'); video.current = v; v.muted = true; v.playsInline = true; v.srcObject = stream; await v.play(); setLive(true); onLive?.(true);
    } catch { setCameraError('The camera is blocked. Allow it in your browser, or upload a photo.'); }
  }, [onLive]);
  useEffect(() => () => { const v = video.current; if (v?.srcObject) (v.srcObject as MediaStream).getTracks().forEach(t => t.stop()); }, []);

  useEffect(() => {
    const element = canvas.current; const context = element?.getContext('2d'); if (!element || !context || !visible) return;
    const scratchCanvas = document.createElement('canvas'); scratchCanvas.width = COLS; scratchCanvas.height = ROWS; const scratch = scratchCanvas.getContext('2d', { willReadFrequently: true }); if (!scratch) return;
    const field = makeField(); const images = new Map<string, HTMLImageElement>(); let sampled: Source | null = null; let ready = false;
    const image = (src: string): HTMLImageElement => { let img = images.get(src); if (!img) { img = new Image(); img.decoding = 'async'; img.src = src; images.set(src, img); } return img; };
    examples.forEach(image);
    let frame = 0; let alive = true; const began = performance.now(); let lastRead = 0; let lastPhase = -1;

    const draw = (now: number) => {
      if (!alive) return;
      const rect = element.getBoundingClientRect(); const dpr = Math.min(window.devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2); const W = rect.width; const H = rect.height;
      const pw = Math.max(1, Math.round(W * dpr)); const ph = Math.max(1, Math.round(H * dpr)); if (element.width !== pw || element.height !== ph) { element.width = pw; element.height = ph; }
      context.setTransform(dpr, 0, 0, dpr, 0, 0); context.clearRect(0, 0, W, H);

      const elapsed = reducedMotion ? PHASES[0].ms + PHASES[1].ms * 0.6 : now - began; const loop = Math.floor(elapsed / TOTAL); let t = elapsed % TOTAL; let k = 0;
      while (k < PHASES.length - 1 && t >= PHASES[k].ms) { t -= PHASES[k].ms; k++; }
      const p = t / PHASES[k].ms; const phase = PHASES[k].id;

      // Which face: the camera, the visitor's photo, or the next example.
      const s = state.current; const liveVideo = s.live && video.current && video.current.readyState >= 2 ? video.current : null;
      const still = s.photo ? image(s.photo) : image(examples[loop % examples.length]); const source: Source = liveVideo ?? still;
      if (liveVideo) ready = sample(liveVideo, scratch, field, true);
      else if (sampled !== still && still.complete && still.naturalWidth > 0) { ready = sample(still, scratch, field, false); sampled = still; }
      else if (sampled !== still) ready = false;
      if (liveVideo) sampled = null;

      // The face box.
      const fw = Math.min(W * 0.74, H * 0.58); const fh = fw * 1.25; const cx = W / 2; const cy = H * 0.46; const cell = fw / COLS;
      if (!ready) { frame = requestAnimationFrame(draw); return; }

      const scan = phase === 'capture' ? ease((p - 0.16) / 0.8) : 1;
      if (phase === 'capture') {
        // The picture itself, and the scan line turning it into points from the top down.
        context.save(); context.beginPath(); context.ellipse(cx, cy, fw * 0.49, fh * 0.49, 0, 0, Math.PI * 2); context.clip();
        const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth; const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
        const want = COLS / ROWS; let cw = sw; let ch = sw / want; if (ch > sh) { ch = sh; cw = sh * want; }
        if (liveVideo) { context.translate(cx * 2, 0); context.scale(-1, 1); }
        context.drawImage(source, (sw - cw) / 2, Math.max(0, (sh - ch) * 0.32), cw, ch, cx - fw / 2, cy - fh / 2, fw, fh);
        context.restore();
        context.fillStyle = PAPER; context.fillRect(cx - fw / 2 - 2, cy - fh / 2 - 2, fw + 4, fh * scan + 2);
      }

      const yawTarget = phase === 'mesh' ? Math.sin(p * Math.PI * 2 * 1.15) * 0.62 * ease(p * 5) * ease((1 - p) * 6) : 0;
      const pitch = phase === 'mesh' ? Math.sin(p * Math.PI * 2 * 0.8 + 0.6) * 0.13 * ease(p * 5) * ease((1 - p) * 6) : 0;
      const cosY = Math.cos(yawTarget); const sinY = Math.sin(yawTarget); const cosP = Math.cos(pitch); const sinP = Math.sin(pitch);
      const focal = fw * 2.4; const zScale = fw * 0.46 * (phase === 'mesh' ? ease(p * 4) : phase === 'coin' ? 1 - ease(p * 5) : 0);
      const morph = phase === 'coin' ? ease(p / 0.34) : 0; const flip = phase === 'coin' ? ease((p - 0.4) / 0.42) * Math.PI * 2 : 0; const flipX = Math.cos(flip);
      const fade = phase === 'coin' ? 1 - ease((p - 0.93) / 0.07) : phase === 'capture' ? 1 : 1; const R = fw * 0.43;
      const rows = phase === 'capture' ? Math.floor(ROWS * scan) : ROWS; let points = 0;

      if (phase === 'coin' && flipX < 0) {
        // The back of the coin: the ticker.
        context.save(); context.translate(cx, cy); context.scale(Math.max(0.02, -flipX), 1); context.globalAlpha = fade;
        context.fillStyle = INK; context.beginPath(); context.arc(0, 0, R * 1.07, 0, Math.PI * 2); context.fill();
        context.strokeStyle = 'rgba(255,255,255,.35)'; context.lineWidth = 1.5; context.setLineDash([2, 5]); context.beginPath(); context.arc(0, 0, R * 0.93, 0, Math.PI * 2); context.stroke(); context.setLineDash([]);
        const text = `$${s.ticker}`; const size = Math.min(R * 0.62, (R * 1.62) / Math.max(3, text.length) * 1.55);
        context.fillStyle = '#fff'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.font = `900 ${size}px Doto, 'Martian Mono', monospace`; context.fillText(text, 0, 0);
        context.font = `500 ${Math.max(8, R * 0.075)}px 'Martian Mono', monospace`; context.fillStyle = 'rgba(255,255,255,.7)'; context.fillText('PEOPLEPAD · SOLANA', 0, R * 0.52);
        context.restore();
      } else {
        // The wire mesh under the points while the head turns.
        const place = (i: number, j: number): [number, number, number] => {
          const idx = j * COLS + i; const x = ((i + 0.5) / COLS - 0.5) * fw; const y = ((j + 0.5) / ROWS - 0.5) * fh; const z = field.depth[idx] * zScale;
          const xr = x * cosY + z * sinY; const zr = -x * sinY + z * cosY; const yr = y * cosP - zr * sinP; const z2 = y * sinP + zr * cosP; const k2 = focal / (focal - z2);
          let px = xr * k2; let py = yr * k2;
          if (morph > 0) {
            const yy = y * (fw / fh); const r = Math.hypot(x, yy); const a = Math.atan2(yy, x);
            const tr = r <= R * 0.84 ? r : R * (0.92 + 0.11 * hash(idx)); const tx = Math.cos(a) * tr; const ty = Math.sin(a) * tr;
            px += (tx - px) * morph; py += (ty - py) * morph;
          }
          return [cx + px * (phase === 'coin' ? Math.max(0.02, flipX) * morph + (1 - morph) : 1), cy + py, z2];
        };
        if (phase === 'mesh' && zScale > 0) {
          context.strokeStyle = INK; context.lineWidth = 0.6; context.globalAlpha = 0.16 * ease(p * 4) * ease((1 - p) * 6); context.beginPath(); const step = 4;
          for (let j = 0; j < ROWS; j += step) for (let i = 0; i < COLS; i += step) {
            if (field.mask[j * COLS + i] < 0.6) continue; const [x, y] = place(i, j);
            if (i + step < COLS && field.mask[j * COLS + i + step] >= 0.6) { const [x2, y2] = place(i + step, j); context.moveTo(x, y); context.lineTo(x2, y2); }
            if (j + step < ROWS && field.mask[(j + step) * COLS + i] >= 0.6) { const [x2, y2] = place(i, j + step); context.moveTo(x, y); context.lineTo(x2, y2); }
          }
          context.stroke();
        }
        context.fillStyle = INK;
        for (let j = 0; j < rows; j++) for (let i = 0; i < COLS; i++) {
          const idx = j * COLS + i; const m = field.mask[idx]; if (m < 0.04) continue;
          const dark = 1 - field.lum[idx]; const [x, y, z] = place(i, j);
          const near = phase === 'mesh' ? 0.62 + 0.38 * Math.min(1, Math.max(0, z / (fw * 0.4) + 0.35)) : 1;
          const rim = morph > 0 && Math.hypot(((i + 0.5) / COLS - 0.5) * fw, ((j + 0.5) / ROWS - 0.5) * fw) > R * 0.84 ? morph : 0;
          const size = cell * (0.22 + 0.78 * dark) * (1 - rim) + cell * 0.74 * rim; if (size < 0.5) continue;
          context.globalAlpha = Math.min(1, m * near * fade * (0.35 + 0.65 * dark) * (1 - rim) + rim * fade);
          context.fillRect(x - size / 2, y - size / 2, size, size); points++;
        }
      }
      context.globalAlpha = 1;

      if (phase === 'capture' && scan > 0 && scan < 1) {
        // The scan line.
        const y = cy - fh / 2 + fh * scan; const glow = context.createLinearGradient(0, y - 34, 0, y); glow.addColorStop(0, 'rgba(255,74,28,0)'); glow.addColorStop(1, 'rgba(255,74,28,.22)');
        context.fillStyle = glow; context.fillRect(cx - fw * 0.56, y - 34, fw * 1.12, 34); context.fillStyle = SIGNAL; context.fillRect(cx - fw * 0.6, y - 1, fw * 1.2, 2);
      }
      if (phase === 'points' || phase === 'capture') {
        // Measuring brackets around the face.
        const a = phase === 'points' ? ease(p * 4) * ease((1 - p) * 5) : 0.5; const bx = fw * 0.53; const by = fh * 0.53; const arm = 16;
        context.strokeStyle = SIGNAL; context.lineWidth = 1.5; context.globalAlpha = a; context.beginPath();
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { context.moveTo(cx + sx * bx, cy + sy * (by - arm)); context.lineTo(cx + sx * bx, cy + sy * by); context.lineTo(cx + sx * (bx - arm), cy + sy * by); }
        context.stroke(); context.globalAlpha = 1;
      }

      // Readouts and the phase rail, written straight to the DOM a few times a second.
      if (now - lastRead > 110 || k !== lastPhase) {
        lastRead = now;
        if (read.current) read.current.textContent = phase === 'mesh' ? `YAW ${yawTarget >= 0 ? '+' : '−'}${Math.abs(yawTarget * 57.3).toFixed(1).padStart(4, '0')}°  ·  ${points.toLocaleString('en-US')} PTS` : phase === 'coin' ? `MINT  ·  $${s.ticker}` : `GRID ${COLS}×${ROWS}  ·  ${points.toLocaleString('en-US')} PTS`;
        bars.current.forEach((bar, i) => { if (bar) bar.style.transform = `scaleX(${i < k ? 1 : i === k ? p : 0})`; });
        if (k !== lastPhase) { labels.current.forEach((label, i) => { if (label) label.dataset.on = i === k ? '1' : '0'; }); lastPhase = k; }
      }
      if (!reducedMotion) frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { alive = false; cancelAnimationFrame(frame); };
  }, [visible, reducedMotion, examples]);

  const who = live ? 'Your camera, live' : photo ? 'Your photo' : 'Example';
  return (
    <div ref={wrap} className={cn('relative overflow-hidden rounded-[32px] bg-mist', className)}>
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-label="A face read into points, turned into a 3D head, then folded into a coin" role="img" />
      <div className="pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-3 sm:inset-x-5 sm:top-5">
        <span className="readout flex items-center gap-2 rounded-full bg-white px-3 py-2 shadow-card"><i className={cn('size-1.5 rounded-full', live ? 'live-dot bg-signal' : 'bg-ink/40')} />{who}</span>
        <span ref={read} className="readout whitespace-pre rounded-full bg-white px-3 py-2 shadow-card max-sm:hidden" />
      </div>
      <div className="absolute inset-x-4 bottom-4 sm:inset-x-5 sm:bottom-5">
        {cameraError && <p className="mb-2 rounded-2xl bg-white px-3.5 py-2.5 text-[13.5px] font-semibold shadow-card">{cameraError}</p>}
        <div className="flex items-end gap-3">
          <ol className="grid min-w-0 flex-1 grid-cols-4 gap-1.5">
            {PHASES.map((ph, i) => (
              <li key={ph.id} ref={el => { labels.current[i] = el; }} data-on="0" className="group min-w-0 text-ink/45 data-[on='1']:text-ink">
                <span className="block h-[3px] overflow-hidden rounded-full bg-ink/10"><i ref={el => { bars.current[i] = el; }} className="block h-full origin-left bg-ink" style={{ transform: 'scaleX(0)' }} /></span>
                <span className="readout mt-2 block truncate !text-[10px] sm:!text-[11px]"><span className="max-sm:hidden">0{i + 1} </span>{ph.label}</span>
              </li>
            ))}
          </ol>
          {canUseCamera && (
            <button type="button" onClick={() => (live ? stop() : void start())} className={cn('press flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-bold shadow-card', live ? 'bg-white text-ink' : 'bg-ink text-white')}>
              {live ? <CameraOff className="size-4" /> : <Camera className="size-4" />}{live ? 'Stop' : 'Use my camera'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

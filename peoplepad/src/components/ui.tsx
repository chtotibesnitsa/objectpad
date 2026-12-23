import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { copy } from '@/lib/format';
import { useLiquid } from '@/hooks/use-liquid';

/* Toasts ------------------------------------------------------------------------------------------------------------ */
type Toast = { id: number; text: string; tone: 'ok' | 'error' };
const ToastCtx = createContext<(text: string, tone?: Toast['tone']) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, tone: Toast['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setItems(list => [...list.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setItems(list => list.filter(t => t.id !== id)), tone === 'error' ? 6000 : 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[90] md:bottom-5 flex flex-col items-center gap-2 px-4">
        {items.map(t => (
          <div key={t.id} role={t.tone === 'error' ? 'alert' : 'status'} className="slide-in pointer-events-auto flex max-w-md items-center gap-3 rounded-full bg-ink py-2.5 pl-3 pr-5 text-[14px] font-semibold text-white shadow-[0_24px_50px_-20px_rgba(12,13,16,.7)]">
            <span className={cn('flex size-6 shrink-0 items-center justify-center rounded-full', t.tone === 'error' ? 'bg-down' : 'bg-up')}>{t.tone === 'error' ? <X className="size-3.5" strokeWidth={3} /> : <Check className="size-3.5" strokeWidth={3} />}</span>
            {t.text}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* Dialog ------------------------------------------------------------------------------------------------------------ */
export function Dialog({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', key); document.body.style.overflow = 'hidden';
    panel.current?.focus();
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; previous?.focus?.(); };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="page-enter fixed inset-0 z-[80] flex items-end justify-center bg-ink/35 p-3 backdrop-blur-sm sm:items-center sm:p-6" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panel} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={cn('card-pop raised max-h-[92dvh] w-full overflow-y-auto rounded-[30px] p-5 outline-none sm:p-7', wide ? 'max-w-2xl' : 'max-w-md')}>
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="display text-[26px]">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="press sunk flex size-10 shrink-0 items-center justify-center rounded-full"><X className="size-4" /></button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/* Small controls ---------------------------------------------------------------------------------------------------- */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)} className="switch disabled:opacity-50" />;
}

export function Seg<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (next: T) => void; options: { id: T; label: ReactNode; disabled?: boolean }[]; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn('seg', className)}>
      {options.map(o => <button key={o.id} type="button" aria-pressed={value === o.id} disabled={o.disabled} onClick={() => onChange(o.id)} className="disabled:opacity-40">{o.label}</button>)}
    </div>
  );
}

export const Spinner = ({ className }: { className?: string }) => <Loader2 aria-hidden className={cn('size-4 animate-spin', className)} />;

/** A copy-to-clipboard chip. Shows a tick for a moment after copying. */
export function CopyChip({ value, label, className, children }: { value: string; label: string; className?: string; children?: ReactNode }) {
  const [done, setDone] = useState<boolean>(false); const toast = useToast();
  return (
    <button type="button" aria-label={`Copy ${label}`} className={cn('press chip normal-case', className)} onClick={async () => { if (await copy(value)) { setDone(true); toast(`${label} copied`); window.setTimeout(() => setDone(false), 1600); } }}>
      {children ?? value}
      {done ? <Check className="size-3.5 text-up" strokeWidth={3} /> : <Copy className="size-3.5 opacity-55" />}
    </button>
  );
}

/** Round picture, or initials on brushed glass when there is no picture. */
export function Avatar({ src, name, size = 44, className }: { src?: string | null; name: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState<boolean>(false);
  const initials = useMemo(() => name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || '·', [name]);
  const style: CSSProperties = { width: size, height: size };
  if (src && !failed) return <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} style={style} className={cn('shrink-0 rounded-full object-cover shadow-[0_0_0_1.5px_#fff,0_0_0_2.5px_rgba(12,13,16,.12)]', className)} />;
  return <span aria-hidden style={{ ...style, fontSize: size * 0.36 }} className={cn('steel flex shrink-0 items-center justify-center rounded-full font-mono font-extrabold text-ink/70', className)}>{initials}</span>;
}

export const Mark = ({ size = 36, className }: { size?: number; className?: string }) => <img src="/brand/mark.svg" alt="" width={size} height={size} className={cn('shrink-0 drop-shadow-[0_6px_10px_rgba(20,24,40,.18)]', className)} />;

/** Liquid glass surface: the highlight follows the pointer, and `tilt` leans the slab a few degrees toward it. */
export function Liquid({ children, className, tilt = 0, clear, style }: { children?: ReactNode; className?: string; tilt?: number; clear?: boolean; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null); useLiquid(ref, tilt);
  return <div ref={ref} style={style} className={cn('liquid', clear && 'liquid-clear', tilt > 0 && 'tilt', className)}>{children}</div>;
}

export function SectionHead({ code, label, title, children, className }: { code: string; label: string; title: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={cn('max-w-3xl', className)}>
      <p className="lab"><span className="text-ink/45">{code}</span>{label}</p>
      <h2 className="editorial-title mt-4">{title}</h2>
      {children && <p className="mt-5 max-w-2xl text-[17px] font-medium leading-relaxed text-ink/65 sm:text-[19px]">{children}</p>}
    </div>
  );
}

/** Tag for anything on screen that is not real, live data. */
export const SampleTag = ({ children = 'Sample', className }: { children?: ReactNode; className?: string }) => <span className={cn('chip !py-1 !text-[10.5px] text-ink/60', className)}>{children}</span>;

export function ErrorNote({ children, className }: { children: ReactNode; className?: string }) {
  if (!children) return null;
  return <p role="alert" className={cn('slide-in rounded-2xl bg-down/10 px-4 py-3 text-[14px] font-semibold text-[#B4232A] shadow-[inset_0_0_0_1px_rgba(229,72,77,.25)]', className)}>{children}</p>;
}

export const shortAddress = (a: string | null | undefined, n = 4): string => (a ? `${a.slice(0, n)}…${a.slice(-n)}` : '');
export function usd(v: number | null | undefined, compact = true): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (v !== 0 && Math.abs(v) < 0.01) { const digits = Math.min(10, Math.max(2, 2 - Math.floor(Math.log10(Math.abs(v))))); return `$${v.toFixed(digits)}`; }
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: compact && Math.abs(v) >= 10_000 ? 'compact' : 'standard', maximumFractionDigits: Math.abs(v) >= 100 ? (compact && Math.abs(v) >= 10_000 ? 1 : 0) : 2 }).format(v);
}
export const pad3 = (n: number): string => String(Math.max(0, n)).padStart(3, '0');
export function ago(at: number): string {
  const s = Math.max(1, Math.round((Date.now() - at) / 1000)); if (s < 60) return `${s}s ago`; const m = Math.round(s / 60); if (m < 60) return `${m}m ago`; const h = Math.round(m / 60); if (h < 48) return `${h}h ago`; return `${Math.round(h / 24)}d ago`;
}
export async function copy(text: string): Promise<boolean> { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } }
export const xIntent = (text: string, url?: string): string => `https://x.com/intent/post?text=${encodeURIComponent(text)}${url ? `&url=${encodeURIComponent(url)}` : ''}`;

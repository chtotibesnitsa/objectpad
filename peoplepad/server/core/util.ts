/** Dependency-free helpers that run unchanged on Deno (Supabase Edge), Node 22+ and Workers. */

export class ApiError extends Error {
  code: string; status: number;
  constructor(code: string, status = 400) { super(code); this.code = code; this.status = status; }
}

const enc = new TextEncoder();
export const utf8 = (s: string): Uint8Array => enc.encode(s);
const buf = (b: Uint8Array): ArrayBuffer => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

export const hex = (b: Uint8Array): string => Array.from(b, n => n.toString(16).padStart(2, '0')).join('');
export function b64(bytes: Uint8Array): string { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); }
export function unb64(text: string): Uint8Array { const s = atob(text.replace(/-/g, '+').replace(/_/g, '/')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; }
export const b64url = (bytes: Uint8Array): string => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58(bytes: Uint8Array): string {
  let zeros = 0; while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits: number[] = [];
  for (const byte of bytes) { let carry = byte; for (let i = 0; i < digits.length; i++) { carry += digits[i] << 8; digits[i] = carry % 58; carry = (carry / 58) | 0; } while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; } }
  return '1'.repeat(zeros) + digits.reverse().map(d => B58[d]).join('');
}
export function unb58(text: string): Uint8Array {
  let zeros = 0; while (zeros < text.length && text[zeros] === '1') zeros++;
  const bytes: number[] = [];
  for (const ch of text) { let carry = B58.indexOf(ch); if (carry < 0) throw new ApiError('WALLET_INVALID'); for (let i = 0; i < bytes.length; i++) { carry += bytes[i] * 58; bytes[i] = carry & 255; carry >>= 8; } while (carry) { bytes.push(carry & 255); carry >>= 8; } }
  const out = new Uint8Array(zeros + bytes.length); bytes.reverse().forEach((b, i) => { out[zeros + i] = b; }); return out;
}
/** True for a base58 string that decodes to a 32-byte Solana public key. */
export function isAddress(text: unknown): text is string {
  if (typeof text !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) return false;
  try { return unb58(text).length === 32; } catch { return false; }
}

export async function sha256(data: string | Uint8Array): Promise<string> { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', buf(typeof data === 'string' ? utf8(data) : data)))); }
export async function hmac(secret: string, data: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', buf(utf8(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, buf(utf8(data))));
}
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i]; return d === 0; }
/** Verifies an Ed25519 signature made by a Solana wallet over `message`. */
export async function verifyEd25519(address: string, message: Uint8Array, signature: Uint8Array): Promise<boolean> {
  if (signature.length !== 64) return false;
  try { const key = await crypto.subtle.importKey('raw', buf(unb58(address)), { name: 'Ed25519' }, false, ['verify']); return await crypto.subtle.verify({ name: 'Ed25519' }, key, buf(signature), buf(message)); } catch { return false; }
}
export const randomHex = (bytes = 32): string => hex(crypto.getRandomValues(new Uint8Array(bytes)));
export const uuid = (): string => crypto.randomUUID();

export const SECURITY_HEADERS: Record<string, string> = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' };
export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...headers } });
}
/** Reads a request body with a hard size limit, so an oversized upload is refused before it fills memory. */
export async function readBytes(request: Request, limit: number): Promise<Uint8Array> {
  const declared = Number(request.headers.get('content-length') ?? '0'); if (declared > limit) throw new ApiError('IMAGE_TOO_LARGE', 413);
  const reader = request.body?.getReader(); if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = []; let total = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > limit) { await reader.cancel().catch(() => undefined); throw new ApiError('IMAGE_TOO_LARGE', 413); } chunks.push(value); }
  const out = new Uint8Array(total); let offset = 0; for (const c of chunks) { out.set(c, offset); offset += c.length; } return out;
}
export async function readJson(request: Request, limit = 64_000): Promise<Record<string, unknown>> {
  const bytes = await readBytes(request, limit); if (!bytes.length) return {};
  try { const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes)); if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed as Record<string, unknown>; } catch { /* fall through */ }
  throw new ApiError('BAD_REQUEST');
}

/**
 * Checks a JPEG and removes every metadata segment (EXIF, GPS, XMP, comments) without re-encoding the pixels.
 * Returns the cleaned bytes with the image size read from the frame header.
 */
export function cleanJpeg(bytes: Uint8Array): { bytes: Uint8Array; width: number; height: number } {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new ApiError('IMAGE_INVALID');
  const parts: Uint8Array[] = [bytes.subarray(0, 2)]; let i = 2; let width = 0; let height = 0;
  while (i + 4 <= bytes.length) {
    if (bytes[i] !== 0xff) throw new ApiError('IMAGE_INVALID');
    const marker = bytes[i + 1];
    if (marker === 0xff) { i++; continue; }
    if (marker === 0xda) { parts.push(bytes.subarray(i)); i = bytes.length; break; }
    const length = (bytes[i + 2] << 8) | bytes[i + 3]; if (length < 2 || i + 2 + length > bytes.length) throw new ApiError('IMAGE_INVALID');
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) { height = (bytes[i + 5] << 8) | bytes[i + 6]; width = (bytes[i + 7] << 8) | bytes[i + 8]; }
    // Keep JFIF (APP0) and everything the decoder needs; drop APP1..APP15 and comments.
    const metadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!metadata) parts.push(bytes.subarray(i, i + 2 + length));
    i += 2 + length;
  }
  if (!width || !height || i !== bytes.length) throw new ApiError('IMAGE_INVALID');
  const total = parts.reduce((n, p) => n + p.length, 0); const out = new Uint8Array(total); let offset = 0; for (const p of parts) { out.set(p, offset); offset += p.length; }
  return { bytes: out, width, height };
}
/** Content type from magic bytes for images a provider returns. */
export function sniffImage(bytes: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return 'image/webp';
  return null;
}
export const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));
/** fetch with a timeout that never throws: returns null on any transport problem. */
export async function tryFetch(url: string, init: RequestInit & { timeout?: number } = {}): Promise<Response | null> {
  try { return await fetch(url, { ...init, signal: AbortSignal.timeout(init.timeout ?? 20_000) }); } catch { return null; }
}

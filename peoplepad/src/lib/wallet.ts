/**
 * Solana wallets through their injected providers (Phantom, Solflare, Backpack). No adapter library: the three calls
 * PeoplePad needs are connect, signMessage and signAndSendTransaction.
 */
export interface Provider {
  publicKey: { toString(): string } | null; isConnected?: boolean;
  connect(options?: { onlyIfTrusted?: boolean }): Promise<unknown>;
  disconnect?(): Promise<void>;
  signMessage(message: Uint8Array, display?: string): Promise<{ signature: Uint8Array } | Uint8Array>;
  signAndSendTransaction(transaction: unknown, options?: unknown): Promise<{ signature: string } | string>;
}
export interface WalletOption { id: 'phantom' | 'solflare' | 'backpack' | 'preview'; name: string; provider: Provider | null; install: string }
type Injected = { phantom?: { solana?: Provider }; solflare?: Provider & { isSolflare?: boolean }; backpack?: Provider; solana?: Provider & { isPhantom?: boolean } };

export function wallets(): WalletOption[] {
  const w = window as unknown as Injected;
  return [
    { id: 'phantom', name: 'Phantom', provider: w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : null), install: 'https://phantom.app/download' },
    { id: 'solflare', name: 'Solflare', provider: w.solflare?.isSolflare ? w.solflare : null, install: 'https://solflare.com/download' },
    { id: 'backpack', name: 'Backpack', provider: w.backpack ?? null, install: 'https://backpack.app/download' },
  ];
}
export const IS_MOBILE = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
/** Opens this page inside Phantom's in-app browser, the dependable way to reach a wallet on a phone. */
export const phantomDeepLink = (): string => `https://phantom.app/ul/browse/${encodeURIComponent(window.location.href)}?ref=${encodeURIComponent(window.location.origin)}`;

let active: Provider | null = null;
export const activeProvider = (): Provider | null => active;
export async function connect(option: WalletOption): Promise<string> {
  if (!option.provider) throw new Error(`${option.name} is not installed in this browser.`);
  await option.provider.connect(); const address = option.provider.publicKey?.toString(); if (!address) throw new Error('The wallet did not share an address.');
  active = option.provider; try { localStorage.setItem('peoplepad.wallet', option.id); } catch { /* ignore */ }
  return address;
}
/** Re-attaches to the wallet used last time, only if it already trusts this site (no pop-up). */
export async function reconnect(): Promise<string | null> {
  let id: string | null = null; try { id = localStorage.getItem('peoplepad.wallet'); } catch { /* ignore */ }
  const option = id === 'preview' ? await previewWallet() : wallets().find(w => w.id === id); if (!option?.provider) return null;
  try { await option.provider.connect({ onlyIfTrusted: true }); active = option.provider; return option.provider.publicKey?.toString() ?? null; } catch { return null; }
}
export async function disconnect(): Promise<void> { try { await active?.disconnect?.(); } catch { /* ignore */ } active = null; try { localStorage.removeItem('peoplepad.wallet'); } catch { /* ignore */ } }

export async function signMessage(message: string): Promise<string> {
  if (!active) throw new Error('Connect your wallet first.');
  const out = await active.signMessage(new TextEncoder().encode(message), 'utf8'); const bytes = out instanceof Uint8Array ? out : out.signature;
  let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s);
}
/**
 * Signs and sends a transaction that pump.fun built (base64 VersionedTransaction, possibly already signed by the new
 * coin's mint key). The wallet shows exactly what it does before the person approves. Returns the signature.
 */
export async function sendTransaction(base64: string): Promise<string> {
  if (!active) throw new Error('Connect your wallet first.');
  const { VersionedTransaction } = await import('@solana/web3.js');
  const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(base64), c => c.charCodeAt(0)));
  const out = await active.signAndSendTransaction(tx); return typeof out === 'string' ? out : out.signature;
}

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(bytes: Uint8Array): string {
  let n = 0n; for (const b of bytes) n = (n << 8n) | BigInt(b);
  let out = ''; while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; out = `1${out}`; }
  return out;
}
/**
 * Preview builds only. A throwaway Ed25519 key made in this browser, so the whole flow can be tried without installing a
 * wallet. It signs the sign-in message for real, holds no funds and is never offered when the site runs against Solana.
 */
export async function previewWallet(): Promise<WalletOption | null> {
  const KEY = 'peoplepad.previewKey';
  try {
    let pair: { privateKey: CryptoKey; publicKey: CryptoKey };
    // Storage can be blocked (private mode, an embedded frame): the key then lasts for this page only.
    let saved: string | null = null; try { saved = localStorage.getItem(KEY); } catch { /* no storage */ }
    if (saved) {
      const jwk = JSON.parse(saved) as { priv: JsonWebKey; pub: JsonWebKey };
      pair = { privateKey: await crypto.subtle.importKey('jwk', jwk.priv, 'Ed25519', true, ['sign']), publicKey: await crypto.subtle.importKey('jwk', jwk.pub, 'Ed25519', true, ['verify']) };
    } else {
      pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as { privateKey: CryptoKey; publicKey: CryptoKey };
      try { localStorage.setItem(KEY, JSON.stringify({ priv: await crypto.subtle.exportKey('jwk', pair.privateKey), pub: await crypto.subtle.exportKey('jwk', pair.publicKey) })); } catch { /* no storage */ }
    }
    const address = base58(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
    const provider: Provider = {
      publicKey: { toString: () => address }, isConnected: true,
      connect: async () => undefined,
      signMessage: async message => ({ signature: new Uint8Array(await crypto.subtle.sign('Ed25519', pair.privateKey, message as BufferSource)) }),
      signAndSendTransaction: async () => { throw new Error('The preview wallet cannot send real transactions.'); },
    };
    return { id: 'preview', name: 'Preview wallet', provider, install: '' };
  } catch { return null; }
}

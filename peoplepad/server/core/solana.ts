import { ApiError, b58, b64, unb58 } from './util.ts';
import type { Config } from './config.ts';
import { rpc } from './pump.ts';

/**
 * The one place the server signs anything: a plain SOL transfer from the treasury wallet to a person's wallet, used to
 * cover the cost of creating their coin. It is off unless PP_TREASURY_KEY is set. The person's own wallet still creates
 * the coin and stays its creator; the treasury only pays for it.
 */
const SYSTEM_PROGRAM = new Uint8Array(32);
const PKCS8_ED25519 = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);

/** Accepts the two usual forms of a Solana secret: 64 bytes (seed + public key) or the 32-byte seed, in base58. */
export function readSecret(text: string): { seed: Uint8Array; publicKey: Uint8Array | null } | null {
  let raw: Uint8Array; try { raw = unb58(text.trim()); } catch { return null; }
  if (raw.length === 64) return { seed: raw.slice(0, 32), publicKey: raw.slice(32) }; if (raw.length === 32) return { seed: raw, publicKey: null }; return null;
}
async function keypair(seed: Uint8Array): Promise<{ key: CryptoKey; publicKey: Uint8Array }> {
  const pkcs8 = new Uint8Array(PKCS8_ED25519.length + 32); pkcs8.set(PKCS8_ED25519); pkcs8.set(seed, PKCS8_ED25519.length);
  const key = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, { name: 'Ed25519' }, true, ['sign']);
  const jwk = await crypto.subtle.exportKey('jwk', key); const x = (jwk.x ?? '').replace(/-/g, '+').replace(/_/g, '/');
  return { key, publicKey: Uint8Array.from(atob(x), c => c.charCodeAt(0)) };
}
export async function addressOf(secret: string): Promise<string | null> { const s = readSecret(secret); return s ? b58((await keypair(s.seed)).publicKey) : null; }

/** A signed legacy transaction with one System Program transfer. Returned as base64, ready for sendTransaction. */
export async function transferTx(secret: string, to: string, lamports: bigint, blockhash: string): Promise<{ transaction: string; signature: string; from: string }> {
  const s = readSecret(secret); if (!s) throw new ApiError('SPONSOR_UNAVAILABLE', 503);
  const { key, publicKey } = await keypair(s.seed); const dest = unb58(to); const recent = unb58(blockhash);
  if (dest.length !== 32 || recent.length !== 32 || lamports <= 0n) throw new ApiError('BAD_REQUEST');
  const data = new Uint8Array(12); const dv = new DataView(data.buffer); dv.setUint32(0, 2, true); dv.setBigUint64(4, lamports, true);
  // Message: header (1 signer, 0 read-only signed, 1 read-only unsigned), 3 accounts, blockhash, 1 instruction.
  const message = new Uint8Array([1, 0, 1, 3, ...publicKey, ...dest, ...SYSTEM_PROGRAM, ...recent, 1, 2, 2, 0, 1, data.length, ...data]);
  const signature = new Uint8Array(await crypto.subtle.sign({ name: 'Ed25519' }, key, message as BufferSource));
  const tx = new Uint8Array(1 + 64 + message.length); tx[0] = 1; tx.set(signature, 1); tx.set(message, 65);
  return { transaction: b64(tx), signature: b58(signature), from: b58(publicKey) };
}

/** Sends SOL from the treasury. Returns the transaction signature once the cluster has accepted it. */
export async function sendFromTreasury(cfg: Config, to: string, lamports: bigint): Promise<string> {
  const latest = await rpc<{ value: { blockhash: string } }>(cfg, 'getLatestBlockhash', [{ commitment: 'finalized' }]);
  if (!latest?.value?.blockhash) throw new ApiError('SPONSOR_UNAVAILABLE', 503);
  const tx = await transferTx(cfg.treasuryKey, to, lamports, latest.value.blockhash);
  const sent = await rpc<string>(cfg, 'sendTransaction', [tx.transaction, { encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 3 }]);
  if (!sent) throw new ApiError('SPONSOR_UNAVAILABLE', 503);
  return tx.signature;
}

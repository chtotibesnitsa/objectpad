/**
 * PeoplePad: types and pure rules shared by the server and the web app.
 * Nothing here touches storage, network or keys.
 */

export const BPS = 10_000;
/** Most an inviter can receive from an invited person's creator fees. The invited person decides, up to this cap. */
export const MAX_LAUNCHER_BPS = 2_000;
export const GENESIS_SLOTS = 100;
export const INVITE_TTL_MS = 14 * 86_400_000;
export const MODEL_ATTEMPTS = 3;
export const SOL = 1_000_000_000;
export const NATIVE_MINT = 'So11111111111111111111111111111111111111112';

export type MediaKind = 'portrait' | 'body' | 'cartoon';
export const MEDIA_KINDS: MediaKind[] = ['portrait', 'body', 'cartoon'];
export const MEDIA_LABEL: Record<MediaKind, { title: string; line: string }> = {
  portrait: { title: 'Face', line: 'A clean studio portrait made from your photo.' },
  body: { title: 'Full body', line: 'Head to toe, the reference for your 3D double.' },
  cartoon: { title: 'Cartoon', line: 'A stylized character of you.' },
};
export type PhotoView = 'face' | 'body';
export type Relationship = 'self' | 'invited';
/** Where creator fees go. `self`: the person's own wallet. `split`: shared with the inviter. `cashback`: paid back to traders. */
export type FeeMode = 'self' | 'split' | 'cashback';
export type PersonState = 'draft' | 'live' | 'hidden' | 'withdrawn';
export type ModelState = 'queued' | 'generating' | 'ready' | 'failed';
/** What a person is known for. They pick it themselves; the board filters by it. */
export type Role = 'trader' | 'creator' | 'streamer' | 'founder' | 'builder' | 'artist' | 'athlete';
export const ROLES: { id: Role; label: string; plural: string }[] = [
  { id: 'trader', label: 'Trader', plural: 'Traders' }, { id: 'creator', label: 'Creator', plural: 'Creators' }, { id: 'streamer', label: 'Streamer', plural: 'Streamers' },
  { id: 'founder', label: 'Founder', plural: 'Founders' }, { id: 'builder', label: 'Builder', plural: 'Builders' }, { id: 'artist', label: 'Artist', plural: 'Artists' }, { id: 'athlete', label: 'Athlete', plural: 'Athletes' },
];
export const roleLabel = (role: Role | null | undefined): string | null => ROLES.find(r => r.id === role)?.label ?? null;

export interface Shareholder { address: string; bps: number }
export interface ModelView { state: ModelState; progress: number; source: MediaKind; url: string | null; attemptsLeft: number; error: string | null; updatedAt: number }
export interface CoinView {
  mint: string; name: string; symbol: string; state: 'pending' | 'live'; signature: string | null; createdAt: number;
  /** Fee destination recorded at launch. `creator` means pump.fun pays creator fees straight to the person's wallet. */
  fees: 'creator' | 'shared' | 'cashback'; sharing: Shareholder[] | null; sharingSignature: string | null;
  /** True only on preview builds: this coin was simulated and does not exist on-chain. */
  preview?: boolean;
}
export interface FeeChoice { mode: FeeMode; launcherBps: number }
export interface MediaView { url: string; at: number }

/** A person's private draft, as its owner sees it. */
export interface PersonDraft {
  id: string; state: PersonState; relationship: Relationship; slug: string | null;
  displayName: string; ticker: string; bio: string; role: Role | null;
  consent: { adult: boolean; self: boolean; likeness: boolean; at: number } | null;
  photos: Partial<Record<PhotoView, { at: number; source: 'camera' | 'upload'; url: string }>>;
  media: Partial<Record<MediaKind, MediaView>>;
  coinImage: MediaKind; model: ModelView | null;
  fee: FeeChoice; invitedBy: { name: string; wallet: string | null } | null;
  /** Set once the treasury has covered this person's launch cost. */
  sponsored: { at: number; sol: number; signature: string | null } | null;
  coin: CoinView | null; createdAt: number; updatedAt: number;
}
export interface PublicPerson {
  slug: string; displayName: string; ticker: string; bio: string; role: Role | null; relationship: Relationship;
  x: { handle: string; name: string; avatar: string | null } | null; wallet: string | null;
  media: Partial<Record<MediaKind, MediaView>>; coinImage: MediaKind; modelUrl: string | null;
  coin: CoinView | null; publishedAt: number; number: number;
}
export interface Market {
  mint: string; priceUsd: number | null; marketCapUsd: number | null; volume24hUsd: number | null;
  /** 0..1 progress along the pump.fun bonding curve, or 1 once graduated. */
  curve: number | null; graduated: boolean; holders: number | null; updatedAt: number;
  /** `preview` marks a simulated market on a preview build. */
  source: 'pump' | 'gecko' | 'none' | 'preview';
}
/** One person's line on the board. Empty until a coin has market data. */
export interface Quote { priceUsd: number | null; capUsd: number | null; change24h: number | null; spark: number[] }
/** A public request for a person to join: their X handle and how many accounts asked. Nothing about them is made. */
export interface Callout { handle: string; callers: number; state: 'open' | 'joined'; slug: string | null; createdAt: number }
export interface Candle { time: number; open: number; high: number; low: number; close: number; volume: number }
export interface Me {
  id: string; wallet: string | null; x: { handle: string; name: string; avatar: string | null } | null; operator: boolean;
  person: PersonDraft | null;
}
export interface Status {
  /** True when this deployment simulates AI, 3D and launches. Never true in production. */
  preview: boolean;
  providers: { images: boolean; vision: boolean; mesh: boolean; x: boolean; launch: boolean; ipfs: boolean };
  platform: { wallet: string | null; bps: number };
  people: number; genesis: { slots: number; taken: number };
  coin: { mint: string; symbol: string } | null;
  links: { x: string | null };
  /** Treasury-paid launches: whether they are on, and how much SOL the treasury sends to cover one. */
  sponsor: { enabled: boolean; sol: number };
}
export interface InvitePreview {
  handle: string; note: string; invitedBy: string; launcherBps: number; state: 'pending' | 'accepted' | 'declined' | 'expired'; expiresAt: number;
}
export interface ActivityEvent { id: string; type: 'launch' | 'join' | 'invite_accepted'; at: number; slug: string | null; name: string; ticker: string | null; image: string | null }

/** $TICKER suggestion from a display name: letters and digits only, upper case, at most 10 characters. */
export function tickerOf(name: string): string {
  const words = name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/[^a-zA-Z0-9 ]/g, '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return 'YOU';
  const base = words.length === 1 ? words[0] : words[0].length <= 6 ? words[0] : words.map(w => w[0]).join('');
  return base.toUpperCase().slice(0, 10);
}
export const validTicker = (t: string): boolean => /^[A-Z0-9]{2,10}$/.test(t);
export function slugify(name: string): string {
  return name.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'person';
}
export const cleanHandle = (h: string): string => h.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '').split(/[/?#]/)[0];
export const validHandle = (h: string): boolean => /^[A-Za-z0-9_]{1,15}$/.test(h);
export const pct = (bps: number): string => `${(bps / 100).toFixed(bps % 100 ? 1 : 0)}%`;

/**
 * Shareholders written to pump.fun's fee sharing config. Shares are basis points of the creator fees pump.fun actually
 * collects for the coin, and always sum to exactly 10,000. Returns null when the person keeps everything, because then no
 * sharing config is needed: pump.fun already pays the coin's creator.
 */
export function shareholders(person: string, fee: FeeChoice, launcher: string | null, platform: { wallet: string | null; bps: number }): Shareholder[] | null {
  const launcherBps = fee.mode === 'split' && launcher && launcher !== person ? Math.min(MAX_LAUNCHER_BPS, Math.max(0, Math.round(fee.launcherBps))) : 0;
  const platformBps = platform.wallet && platform.wallet !== person ? Math.min(BPS, Math.max(0, platform.bps)) : 0;
  if (!launcherBps && !platformBps) return null;
  const merged = new Map<string, number>();
  const add = (address: string, bps: number) => { if (bps > 0) merged.set(address, (merged.get(address) ?? 0) + bps); };
  add(person, BPS - launcherBps - platformBps);
  if (launcher) add(launcher, launcherBps);
  if (platform.wallet) add(platform.wallet, platformBps);
  return [...merged].map(([address, bps]) => ({ address, bps }));
}

/** Plain-language messages for every error code the API returns. */
export const ERRORS: Record<string, string> = {
  UNAUTHORIZED: 'Your session expired. Connect your wallet again.',
  NOT_FOUND: 'We could not find that.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
  CALLOUT_CLOSED: 'That person asked not to be listed here.',
  SPONSOR_OFF: 'Treasury-paid launches are not switched on yet.',
  SPONSOR_USED: 'The treasury already covered your launch.',
  SPONSOR_BUDGET: 'The treasury has covered all of today\u2019s launches. Try again tomorrow, or pay the network fee yourself.',
  SPONSOR_UNAVAILABLE: 'The treasury could not send right now. Nothing was charged. Try again in a minute.',
  BAD_REQUEST: 'That request was not valid.',
  WALLET_INVALID: 'That is not a valid Solana wallet address.',
  SIGNATURE_INVALID: 'The signature did not match this wallet. Nothing was saved.',
  NONCE_EXPIRED: 'That sign-in request expired. Try again.',
  CONSENT_REQUIRED: 'Confirm the three statements first.',
  NAME_INVALID: 'Use a name of 2 to 40 characters.',
  TICKER_INVALID: 'Tickers are 2 to 10 letters or numbers.',
  TICKER_TAKEN: 'That ticker already belongs to someone on PeoplePad. Pick another.',
  BIO_INVALID: 'Keep the bio under 280 characters.',
  IMAGE_INVALID: 'That file is not a photo we can read. Use a JPEG from your camera.',
  IMAGE_TOO_LARGE: 'That photo is too large. Try again.',
  PHOTO_NO_PERSON: 'We could not see a person. Step into the frame and retake.',
  PHOTO_MULTIPLE_PEOPLE: 'Only you in the frame, please.',
  PHOTO_NOT_ADULT: 'PeoplePad is for adults only.',
  PHOTO_NOT_CLOTHED: 'Please retake fully clothed.',
  PHOTO_OF_SCREEN: 'That looks like a photo of a screen, a print or a poster. Use your own live camera.',
  PHOTO_NO_FACE: 'We could not see your face clearly. Remove hats or sunglasses and retake.',
  PHOTO_REQUIRED: 'Take your face photo first.',
  SCREENING_UNAVAILABLE: 'Our photo check is busy. Try again in a moment.',
  IMAGES_NOT_CONFIGURED: 'The image engine is not connected yet.',
  IMAGE_FAILED: 'The image engine could not make that one. Try again.',
  IMAGE_BUDGET: 'You have used today\u2019s image generations. Try again tomorrow.',
  MESH_NOT_CONFIGURED: 'The 3D engine is not connected yet.',
  MODEL_ACTIVE: 'Your 3D double is already being built.',
  MODEL_ATTEMPTS_USED: 'You have used all 3 builds for your double.',
  MODEL_SOURCE_MISSING: 'Generate that image first, then build the 3D double from it.',
  MESH_FAILED: 'The 3D engine could not build this one. Try again.',
  MESH_BUDGET: 'Today\u2019s 3D builds are used up. Try again tomorrow.',
  NOT_READY: 'Finish the earlier steps first.',
  ALREADY_LIVE: 'Your coin is already live.',
  WALLET_REQUIRED: 'Connect a Solana wallet first.',
  LAUNCH_NOT_CONFIGURED: 'Launches are not switched on yet.',
  LAUNCH_FAILED: 'pump.fun did not accept the launch request. Nothing was sent. Try again.',
  LAUNCH_NOT_CONFIRMED: 'We could not see that transaction on Solana yet. Wait a few seconds and check again.',
  FEES_NOT_NEEDED: 'No fee split is needed: pump.fun already pays your wallet.',
  HANDLE_INVALID: 'Check the X handle: letters, numbers and underscores, up to 15 characters.',
  INVITE_INVALID: 'This invitation link is not valid.',
  INVITE_EXPIRED: 'This invitation expired. Ask for a new one.',
  INVITE_USED: 'This invitation was already answered.',
  INVITE_OWN: 'You created this invitation, so you cannot accept it.',
  X_REQUIRED: 'Sign in with X first, so we know the invitation reached the right person.',
  X_MISMATCH: 'This invitation is for a different X account.',
  X_NOT_CONFIGURED: 'X sign-in is not connected yet.',
  X_FAILED: 'X sign-in did not complete. Try again.',
  X_TAKEN: 'That X account is already linked to another PeoplePad profile.',
  PERSON_EXISTS: 'You already have a PeoplePad profile.',
  REPORT_INVALID: 'Describe the problem in at least 10 characters.',
  TRADE_FAILED: 'pump.fun could not build that trade. Try a different amount.',
  FORBIDDEN: 'You cannot do that.',
};

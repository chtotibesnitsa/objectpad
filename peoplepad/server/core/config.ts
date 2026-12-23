import { isAddress } from './util.ts';

export type Env = Record<string, string | undefined>;

/** Runtime configuration, resolved once from environment variables. Names are listed in DEPLOY.md. */
export interface Config {
  /** Public site origin, e.g. https://peoplepad.fun. Empty means "use the request origin". */
  origin: string;
  /** Preview mode: AI, 3D and launches are simulated. Only the local dev server turns this on. */
  mock: boolean;
  sessionSecret: string;
  gatewayKey: string; gatewayUrl: string; imageModels: string[]; visionModels: string[];
  meshyKey: string; meshyUrl: string; meshyModel: string;
  xClientId: string; xClientSecret: string;
  rpcUrl: string; pumpApi: string; pumpDataApi: string; launchEnabled: boolean;
  pinataJwt: string;
  platformWallet: string | null; platformBps: number;
  operators: string[];
  coin: { mint: string; symbol: string } | null;
  xUrl: string | null;
  limits: { userImagesPerDay: number; imagesPerDay: number; modelsPerDay: number };
  /** X handles the operator wants on the call-out board from day one. */
  callouts: string[];
  /** Treasury wallet secret (base58). When set, the treasury can cover the cost of a person's launch. */
  treasuryKey: string; sponsorLamports: number; sponsorsPerDay: number;
}

const list = (v: string | undefined): string[] => (v ?? '').split(',').map(s => s.trim()).filter(Boolean);
const int = (v: string | undefined, fallback: number): number => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback; };

export function loadConfig(env: Env): Config {
  const platformWallet = isAddress(env.PP_PLATFORM_WALLET) ? env.PP_PLATFORM_WALLET : null;
  const coinMint = isAddress(env.PP_COIN_MINT) ? env.PP_COIN_MINT : null;
  return {
    origin: (env.PP_ORIGIN ?? '').trim().replace(/\/$/, ''),
    mock: env.PP_MOCK === '1',
    sessionSecret: env.PP_SESSION_SECRET ?? '',
    gatewayKey: env.AI_GATEWAY_API_KEY ?? '',
    gatewayUrl: (env.AI_GATEWAY_URL ?? 'https://ai-gateway.vercel.sh/v1').replace(/\/$/, ''),
    imageModels: list(env.PP_IMAGE_MODEL).length ? list(env.PP_IMAGE_MODEL) : ['google/gemini-3.1-flash-image', 'openai/gpt-image-2'],
    visionModels: list(env.PP_VISION_MODEL).length ? list(env.PP_VISION_MODEL) : ['google/gemini-3.8-flash', 'openai/gpt-5.4-mini', 'google/gemini-3.5-flash'],
    meshyKey: env.MESHY_API_KEY ?? '',
    meshyUrl: (env.MESHY_API_URL ?? 'https://api.meshy.ai').replace(/\/$/, ''),
    meshyModel: env.PP_MESHY_MODEL?.trim() || 'meshy-6-lite',
    xClientId: env.X_CLIENT_ID ?? '', xClientSecret: env.X_CLIENT_SECRET ?? '',
    rpcUrl: env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com',
    pumpApi: (env.PUMP_API_URL ?? 'https://fun-block.pump.fun').replace(/\/$/, ''),
    pumpDataApi: (env.PUMP_DATA_API_URL ?? 'https://frontend-api-v3.pump.fun').replace(/\/$/, ''),
    launchEnabled: env.PP_LAUNCH_ENABLED === 'true',
    pinataJwt: env.PINATA_JWT ?? '',
    platformWallet, platformBps: platformWallet ? Math.min(2_000, int(env.PP_PLATFORM_BPS, 1_000)) : 0,
    operators: list(env.PP_OPERATORS).filter(isAddress),
    coin: coinMint ? { mint: coinMint, symbol: (env.PP_COIN_SYMBOL ?? 'PEOPLE').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 10) || 'PEOPLE' } : null,
    xUrl: /^https:\/\/(x|twitter)\.com\/[A-Za-z0-9_]{1,15}$/.test(env.PP_X_URL ?? '') ? env.PP_X_URL as string : null,
    limits: { userImagesPerDay: int(env.PP_USER_DAILY_IMAGES, 12), imagesPerDay: int(env.PP_DAILY_IMAGES, 600), modelsPerDay: int(env.PP_DAILY_MODELS, 120) },
    callouts: list(env.PP_CALLOUTS).map(h => h.replace(/^@/, '')).filter(h => /^[A-Za-z0-9_]{1,15}$/.test(h)).slice(0, 40),
    treasuryKey: (env.PP_TREASURY_KEY ?? '').trim(),
    sponsorLamports: Math.round(Math.min(0.2, Math.max(0.005, Number(env.PP_SPONSOR_SOL) || 0.03)) * 1_000_000_000), sponsorsPerDay: int(env.PP_SPONSORS_PER_DAY, 50),
  };
}

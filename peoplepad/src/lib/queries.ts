import { useQuery } from '@tanstack/react-query';
import type { ActivityEvent, Callout, Candle, Market, PublicPerson, Quote } from '@shared/types';
import { api } from './api';

export interface Board { people: PublicPerson[]; quotes: Record<string, Quote> }
/** The board. `fast` is for preview builds, where prices are simulated in the tab and can tick every few seconds. */
export const usePeople = (limit = 24, fast = false) => useQuery({ queryKey: ['people', limit], queryFn: () => api<Board>(`/people?limit=${limit}`, { auth: false }), staleTime: fast ? 2_000 : 10_000, refetchInterval: fast ? 3_500 : 20_000 });
export const useCallouts = () => useQuery({ queryKey: ['callouts'], queryFn: () => api<{ callouts: Callout[] }>('/callouts', { auth: false }).then(r => r.callouts), staleTime: 10_000, refetchInterval: 30_000 });
export const useActivity = () => useQuery({ queryKey: ['activity'], queryFn: () => api<{ events: ActivityEvent[] }>('/activity', { auth: false }).then(r => r.events), staleTime: 10_000, refetchInterval: 20_000 });
export const usePerson = (slug: string | undefined) => useQuery({ queryKey: ['person', slug], enabled: !!slug, queryFn: () => api<{ person: PublicPerson; market: Market | null }>(`/people/${slug}`, { auth: false }), staleTime: 8_000, refetchInterval: 15_000, retry: false });
export const useCandles = (slug: string | undefined, enabled: boolean) => useQuery({ queryKey: ['candles', slug], enabled: !!slug && enabled, queryFn: () => api<{ candles: Candle[] }>(`/people/${slug}/candles`, { auth: false }).then(r => r.candles), staleTime: 20_000, refetchInterval: 30_000 });
export const useTreasury = () => useQuery({ queryKey: ['treasury'], queryFn: () => api<{ wallet: string | null; bps: number; sol: number | null }>('/treasury', { auth: false }), staleTime: 30_000 });

const SOL_MINT = 'So11111111111111111111111111111111111111112';
/** The live SOL price, straight from GeckoTerminal's public API. Returns null when it cannot be reached. */
export const useSolPrice = () => useQuery({
  queryKey: ['sol-usd'], staleTime: 60_000, refetchInterval: 60_000, retry: false,
  queryFn: async (): Promise<number | null> => {
    try {
      const r = await fetch(`https://api.geckoterminal.com/api/v2/simple/networks/solana/token_price/${SOL_MINT}`, { headers: { accept: 'application/json' } }); if (!r.ok) return null;
      const body = await r.json() as { data?: { attributes?: { token_prices?: Record<string, string> } } }; const v = Number(body.data?.attributes?.token_prices?.[SOL_MINT]);
      return Number.isFinite(v) && v > 0 ? v : null;
    } catch { return null; }
  },
});

import { useQuery } from '@tanstack/react-query';
import type { ActivityEvent, Candle, Market, PublicPerson } from '@shared/types';
import { api } from './api';

export const usePeople = (limit = 24) => useQuery({ queryKey: ['people', limit], queryFn: () => api<{ people: PublicPerson[] }>(`/people?limit=${limit}`, { auth: false }).then(r => r.people), staleTime: 10_000, refetchInterval: 30_000 });
export const useActivity = () => useQuery({ queryKey: ['activity'], queryFn: () => api<{ events: ActivityEvent[] }>('/activity', { auth: false }).then(r => r.events), staleTime: 10_000, refetchInterval: 20_000 });
export const usePerson = (slug: string | undefined) => useQuery({ queryKey: ['person', slug], enabled: !!slug, queryFn: () => api<{ person: PublicPerson; market: Market | null }>(`/people/${slug}`, { auth: false }), staleTime: 8_000, refetchInterval: 15_000, retry: false });
export const useCandles = (slug: string | undefined, enabled: boolean) => useQuery({ queryKey: ['candles', slug], enabled: !!slug && enabled, queryFn: () => api<{ candles: Candle[] }>(`/people/${slug}/candles`, { auth: false }).then(r => r.candles), staleTime: 20_000, refetchInterval: 30_000 });
export const useTreasury = () => useQuery({ queryKey: ['treasury'], queryFn: () => api<{ wallet: string | null; bps: number; sol: number | null }>('/treasury', { auth: false }), staleTime: 30_000 });

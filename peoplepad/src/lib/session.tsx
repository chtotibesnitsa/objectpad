import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Me, PersonDraft, Status } from '@shared/types';
import { api, getToken, send, setToken } from './api';
import { LOCAL } from './asset';
import * as wallet from './wallet';

interface Session {
  me: Me | null; loading: boolean; status: Status | null;
  /** Connects a wallet, signs the sign-in message and starts a session. */
  signIn(option: wallet.WalletOption): Promise<Me>;
  signOut(): Promise<void>;
  /** Sends the browser to X to sign in, or to link X to the current account. */
  signInWithX(returnTo: string, previewHandle?: string): Promise<void>;
  refresh(): Promise<void>;
  setPerson(person: PersonDraft | null): void;
  /** True once the wallet behind this session is attached to the page and can sign. */
  walletReady: boolean;
  /** Makes sure the session's wallet is connected in this tab before a transaction. */
  ensureWallet(): Promise<void>;
  connectOpen: boolean; openConnect(open: boolean): void;
}
const Ctx = createContext<Session | null>(null);
export const ME_KEY = ['me'] as const;

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient(); const [connectOpen, openConnect] = useState<boolean>(false); const [walletReady, setWalletReady] = useState<boolean>(false);
  const status = useQuery({ queryKey: ['status'], queryFn: () => api<Status>('/status', { auth: false }), staleTime: 30_000, refetchInterval: 60_000 });
  const meQuery = useQuery({ queryKey: ME_KEY, queryFn: async () => { if (!getToken()) return null; try { return await api<Me>('/me'); } catch (e) { if ((e as { status?: number }).status === 401) { setToken(null); return null; } throw e; } }, staleTime: 15_000 });
  const me = meQuery.data ?? null;
  useEffect(() => { if (!me?.wallet) { setWalletReady(false); return; } let alive = true; void wallet.reconnect().then(address => { if (alive) setWalletReady(address === me.wallet); }); return () => { alive = false; }; }, [me?.wallet]);

  const signIn = useCallback(async (option: wallet.WalletOption): Promise<Me> => {
    const address = await wallet.connect(option);
    const { nonce, message } = await api<{ nonce: string; message: string }>('/auth/nonce', { body: { address }, auth: false });
    const signature = await wallet.signMessage(message);
    const out = await api<{ token: string; me: Me }>('/auth/wallet', { body: { address, nonce, signature } });
    setToken(out.token); client.setQueryData(ME_KEY, out.me); setWalletReady(true); return out.me;
  }, [client]);
  const signOut = useCallback(async () => { setToken(null); await wallet.disconnect(); client.setQueryData(ME_KEY, null); setWalletReady(false); }, [client]);
  const signInWithX = useCallback(async (returnTo: string, previewHandle?: string) => {
    const { url } = await api<{ url: string }>('/auth/x/start', { body: { returnTo, handle: previewHandle } });
    if (!LOCAL) { window.location.assign(url); return; }
    // Preview builds have no X to visit: finish the simulated sign-in in place.
    const back = new URL(url); const res = await send(back.pathname.replace(/^\/api/, '') + back.search, { method: 'GET' });
    const token = new URLSearchParams(new URL(res.headers.get('location') ?? 'https://x/').hash.slice(1)).get('token');
    if (token) { setToken(token); await client.invalidateQueries({ queryKey: ME_KEY }); }
  }, [client]);
  const refresh = useCallback(async () => { await client.invalidateQueries({ queryKey: ME_KEY }); }, [client]);
  const setPerson = useCallback((person: PersonDraft | null) => { client.setQueryData<Me | null>(ME_KEY, old => (old ? { ...old, person } : old)); }, [client]);
  const ensureWallet = useCallback(async () => {
    if (!me?.wallet) throw new Error('Connect a Solana wallet first.');
    if (wallet.activeProvider()?.publicKey?.toString() === me.wallet) return;
    const again = await wallet.reconnect(); if (again === me.wallet) { setWalletReady(true); return; }
    throw new Error('Open the wallet you signed in with, then try again.');
  }, [me?.wallet]);

  const value = useMemo<Session>(() => ({ me, loading: meQuery.isLoading, status: status.data ?? null, signIn, signOut, signInWithX, refresh, setPerson, walletReady, ensureWallet, connectOpen, openConnect }), [me, meQuery.isLoading, status.data, signIn, signOut, signInWithX, refresh, setPerson, walletReady, ensureWallet, connectOpen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useSession(): Session { const v = useContext(Ctx); if (!v) throw new Error('SessionProvider missing'); return v; }

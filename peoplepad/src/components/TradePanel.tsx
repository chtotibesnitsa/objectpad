import { useState } from 'react';
import { ArrowDownUp, ExternalLink, Wallet } from 'lucide-react';
import { useSession } from '@/lib/session';
import { api, errorText } from '@/lib/api';
import { sendTransaction } from '@/lib/wallet';
import { SOL, type CoinView } from '@shared/types';
import { cn } from '@/lib/utils';
import { ErrorNote, Seg, Spinner, useToast } from './ui';

const TOKEN_UNITS = 1_000_000; // pump.fun coins have 6 decimals
const BUY_PRESETS = ['0.1', '0.5', '1']; const SELL_PRESETS = ['100000', '1000000', '10000000'];
const compact = (v: string): string => new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(Number(v));

/**
 * Buy or sell a person's coin. pump.fun builds the swap for the signed-in wallet; the wallet shows the exact amounts and
 * the person approves it there. PeoplePad never holds funds and adds no fee of its own.
 */
export function TradePanel({ coin, className }: { coin: CoinView; className?: string }) {
  const session = useSession(); const toast = useToast();
  const [side, setSide] = useState<'buy' | 'sell'>('buy'); const [amount, setAmount] = useState<string>('0.1'); const [slippage, setSlippage] = useState<'1' | '3' | '5'>('3');
  const [busy, setBusy] = useState<boolean>(false); const [error, setError] = useState<string | null>(null); const [done, setDone] = useState<string | null>(null);
  const value = Number(amount); const valid = Number.isFinite(value) && value > 0 && (side === 'sell' || value <= 100);
  const flip = (next: 'buy' | 'sell') => { setSide(next); setAmount(next === 'buy' ? '0.1' : '1000000'); setError(null); setDone(null); };

  const trade = async () => {
    setBusy(true); setError(null); setDone(null);
    try {
      await session.ensureWallet();
      const units = BigInt(Math.round(value * (side === 'buy' ? SOL : TOKEN_UNITS))).toString();
      const tx = await api<{ transaction: string | null }>('/trade', { body: { mint: coin.mint, side, amount: units, slippagePct: Number(slippage) } });
      if (!tx.transaction) throw new Error('This coin cannot be traded here yet.');
      const signature = await sendTransaction(tx.transaction); setDone(signature); toast(side === 'buy' ? 'Buy sent' : 'Sell sent');
    } catch (e) { setError(/reject|denied|cancel/i.test(errorText(e)) ? 'You closed the wallet request. Nothing was sent.' : errorText(e)); }
    finally { setBusy(false); }
  };

  if (coin.preview) return (
    <div className={cn('sunk rounded-[26px] p-5', className)}>
      <p className="text-[16px] font-extrabold">Trading is off for this coin</p>
      <p className="mt-1.5 text-[14.5px] font-medium leading-relaxed text-ink/60">It was launched on the preview build, so it does not exist on Solana and has no price.</p>
    </div>
  );
  return (
    <div className={cn('raised rounded-[28px] p-4 sm:p-5', className)}>
      <div className="flex items-center justify-between gap-3">
        <Seg label="Buy or sell" value={side} onChange={flip} options={[{ id: 'buy', label: 'Buy' }, { id: 'sell', label: 'Sell' }]} />
        <a href={`https://pump.fun/coin/${coin.mint}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[13px] font-bold text-ink/55 hover:text-ink">pump.fun<ExternalLink className="size-3.5" /></a>
      </div>
      <div className="relative mt-4">
        <label htmlFor="pp-amount" className="sr-only">{side === 'buy' ? 'Amount in SOL' : `Amount of ${coin.symbol}`}</label>
        <input id="pp-amount" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, '').slice(0, 14))} className="tnum h-[68px] w-full !rounded-[22px] !pr-24 font-mono !text-[26px] !font-extrabold" />
        <span className="pointer-events-none absolute right-5 top-1/2 -translate-y-1/2 font-mono text-[15px] font-extrabold text-ink/45">{side === 'buy' ? 'SOL' : coin.symbol}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {(side === 'buy' ? BUY_PRESETS : SELL_PRESETS).map(p => <button key={p} type="button" onClick={() => setAmount(p)} aria-pressed={amount === p} className={cn('press chip', amount === p && '!bg-ink !text-white')}>{side === 'buy' ? `${p} SOL` : compact(p)}</button>)}
        <span className="ml-auto flex items-center gap-2 text-[12.5px] font-bold text-ink/50"><ArrowDownUp className="size-3.5" />Slippage
          <select aria-label="Slippage tolerance" value={slippage} onChange={e => setSlippage(e.target.value as '1' | '3' | '5')} className="!rounded-full !px-3 !py-1.5 font-mono !text-[12.5px] !font-extrabold"><option value="1">1%</option><option value="3">3%</option><option value="5">5%</option></select>
        </span>
      </div>
      <ErrorNote className="mt-4">{error}</ErrorNote>
      {done && <p className="slide-in mt-4 rounded-2xl bg-up/10 px-4 py-3 text-[14px] font-semibold text-[#0B7A3B] shadow-[inset_0_0_0_1px_rgba(18,161,80,.25)]">Sent. <a className="underline" href={`https://solscan.io/tx/${done}`} target="_blank" rel="noreferrer">View the transaction</a></p>}
      {!session.me?.wallet ? (
        <button type="button" onClick={() => session.openConnect(true)} className="press cta-hero mt-4 min-h-[58px] w-full justify-center text-[16px]"><Wallet className="size-5" />{session.me ? 'Add a wallet to trade' : 'Sign in to trade'}</button>
      ) : (
        <button type="button" onClick={() => void trade()} disabled={!valid || busy} className={cn('press mt-4 flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-full text-[16px] font-extrabold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.3),0_18px_30px_-16px_rgba(12,13,16,.6)] disabled:opacity-50', side === 'buy' ? 'bg-gradient-to-b from-[#17B45C] to-[#0E8F45]' : 'bg-gradient-to-b from-[#33363E] to-[#0C0D10]')}>
          {busy && <Spinner />}{busy ? 'Approve in your wallet' : `${side === 'buy' ? 'Buy' : 'Sell'} $${coin.symbol}`}
        </button>
      )}
      <p className="mt-3 text-center text-[12.5px] font-medium text-ink/45">Your wallet shows the exact amounts before you approve. Coins can go to zero.</p>
    </div>
  );
}

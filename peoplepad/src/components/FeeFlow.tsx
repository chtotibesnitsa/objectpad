import { BPS, pct } from '@shared/types';
import { cn } from '@/lib/utils';

export interface Share { label: string; bps: number; tone: 'you' | 'inviter' | 'platform' | 'traders'; note?: string }
const TONE: Record<Share['tone'], string> = {
  you: 'linear-gradient(180deg, #17B45C, #0E8F45)',
  inviter: 'linear-gradient(180deg, #3A3E47, #17191E)',
  platform: 'linear-gradient(180deg, #C9CED6, #AEB4BE)',
  traders: 'linear-gradient(180deg, #3A3E47, #17191E)',
};

/** What happens to creator fees for a given choice. All numbers are shares of the creator fee pump.fun pays out. */
export function feeShares(mode: 'self' | 'split' | 'cashback', inviterBps: number, platformBps: number, hasInviter: boolean): Share[] {
  if (mode === 'cashback') return [{ label: 'Traders', bps: BPS, tone: 'traders', note: 'Paid back to people who trade your coin' }];
  const inviter = mode === 'split' && hasInviter ? inviterBps : 0;
  return [
    { label: 'You', bps: BPS - inviter - platformBps, tone: 'you', note: 'Straight to your wallet' },
    ...(inviter ? [{ label: 'Whoever invited you', bps: inviter, tone: 'inviter' as const, note: 'Only if you choose to share' }] : []),
    ...(platformBps ? [{ label: 'PeoplePad treasury', bps: platformBps, tone: 'platform' as const, note: 'Keeps the scanners running' }] : []),
  ];
}

/** One bar split by who receives the creator fees, with a legend. Widths animate when the choice changes. */
export function FeeFlow({ shares, className, dark }: { shares: Share[]; className?: string; dark?: boolean }) {
  return (
    <div className={className}>
      <div className={cn('flex h-14 gap-1 overflow-hidden rounded-[18px] p-1', dark ? 'bg-white/10' : 'sunk')} role="img" aria-label={shares.map(s => `${s.label} ${pct(s.bps)}`).join(', ')}>
        {shares.map(s => (
          <div key={s.tone} className="relative flex min-w-0 items-center justify-center overflow-hidden rounded-[14px] transition-[flex-grow] duration-700 ease-[cubic-bezier(.2,.9,.25,1)]" style={{ flexGrow: Math.max(s.bps, 1), flexBasis: 0, background: TONE[s.tone], boxShadow: 'inset 0 1px 0 rgba(255,255,255,.3)' }}>
            <span className={cn('tnum truncate px-2 font-mono text-[13px] font-extrabold', s.tone === 'platform' ? 'text-ink' : 'text-white')}>{pct(s.bps)}</span>
          </div>
        ))}
      </div>
      <ul className="mt-4 grid gap-2.5">
        {shares.map(s => (
          <li key={s.tone} className="flex items-center gap-3 text-[14.5px]">
            <i className="size-3 shrink-0 rounded-[4px]" style={{ background: TONE[s.tone] }} />
            <span className="font-bold">{s.label}</span>
            {s.note && <span className={cn('hidden truncate font-medium sm:inline', dark ? 'text-white/50' : 'text-ink/50')}>{s.note}</span>}
            <span className="tnum ml-auto font-mono font-extrabold">{pct(s.bps)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

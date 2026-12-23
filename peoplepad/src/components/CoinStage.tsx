import { Suspense, lazy } from 'react';
import type { PersonDraft } from '@shared/types';
import { cn } from '@/lib/utils';

const Viewer = lazy(() => import('@/three/Viewer'));

/**
 * The coin with the person behind it: their 3D human turning when it is built, otherwise their full-body or portrait
 * image, and the coin itself spinning in front.
 */
export function CoinStage({ person, live, className }: { person: PersonDraft; live?: boolean; className?: string }) {
  const coin = person.media[person.coinImage]?.url; const model = person.model?.state === 'ready' ? person.model.url : null;
  const behind = person.media.body?.url ?? person.media.portrait?.url ?? coin;
  return (
    <div className={cn('relative aspect-[4/4.6] overflow-hidden rounded-[28px] bg-[#E9E9E5] shadow-pop', className)}>
      {model ? <Suspense fallback={null}><Viewer src={model} className="absolute inset-0" label="" controls={false} /></Suspense>
        : behind && <img src={behind} alt="" className="absolute inset-0 size-full scale-110 object-cover opacity-80 blur-[2px]" />}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-ink/55 to-transparent" />
      <div className="viewfinder pointer-events-none absolute inset-4"><span /><span /><span /><span /></div>
      <span className="lg-dark tnum absolute left-4 top-4 flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-bold"><i className={cn('size-1.5 rounded-full', live ? 'live-dot bg-[#3DDC97]' : 'bg-white/70')} />{model ? '3D human' : 'Likeness'} · {live ? 'live' : 'ready'}</span>
      <div className="coin-wrap absolute bottom-[21%] right-[7%] w-[36%]">
        <div className="coin-spin relative aspect-square">
          <span className="coin-face absolute inset-0 overflow-hidden rounded-full bg-white ring-[5px] ring-white">{coin && <img src={coin} alt="" className="size-full object-cover" />}</span>
          <span className="coin-face coin-back absolute inset-0 flex items-center justify-center rounded-full bg-ink text-[clamp(15px,3.4vw,22px)] font-bold tracking-[-0.02em] text-white ring-[5px] ring-white">${person.ticker}</span>
        </div>
        <i className="coin-shadow" />
      </div>
      <div className="lg-dark absolute inset-x-3 bottom-3 flex items-center justify-between gap-3 rounded-[18px] px-4 py-3">
        <span className="min-w-0"><span className="block truncate text-[17px] font-bold">{person.displayName}</span><span className="tnum text-[13px] font-semibold text-white/80">${person.ticker} · Solana</span></span>
        <span className="shrink-0 rounded-full bg-white/20 px-2.5 py-1 text-[12px] font-bold">pump.fun</span>
      </div>
    </div>
  );
}

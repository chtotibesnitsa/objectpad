import { Link } from 'react-router-dom';
import { ArrowRight, ScanFace } from 'lucide-react';
import { usePeople } from '@/lib/queries';
import { useSession } from '@/lib/session';
import { pad3 } from '@/lib/format';
import { GENESIS_SLOTS } from '@shared/types';
import { Reveal } from '@/three/Reveal';
import { PointCloud } from '@/three/PointCloud';
import { SectionHead } from '@/components/ui';

export default function People() {
  const people = usePeople(60); const { status } = useSession(); const list = people.data ?? [];
  return (
    <div className="page pb-10 pt-10 sm:pt-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <SectionHead code="PP" label="Directory" title="People.">{status ? `${status.people} ${status.people === 1 ? 'person has' : 'people have'} tokenized themselves. Every page here was started by the person on it.` : 'Everyone who tokenized themselves.'}</SectionHead>
        <Link to="/tokenize" className="press cta-hero min-h-14 py-1.5 pl-1.5 pr-6 text-[16px]"><span className="orb size-11"><ScanFace className="size-5" /></span>Add myself<ArrowRight className="size-4 opacity-70" /></Link>
      </div>
      {list.length > 0 ? (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {list.map((p, i) => (
            <Reveal key={p.slug} delay={(i % 4) * 60}>
              <li>
                <Link to={`/p/${p.slug}`} className="glass lift group block rounded-[30px] p-2">
                  <div className="mirror relative aspect-[4/5] overflow-hidden rounded-[23px]">
                    {p.media[p.coinImage] && <img src={p.media[p.coinImage]!.url} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />}
                    {p.number <= GENESIS_SLOTS && <span className="num-badge absolute left-3 top-3">#{pad3(p.number)}</span>}
                    {p.modelUrl && <span className="chip absolute right-3 top-3 !py-1 !text-[10.5px]">3D</span>}
                  </div>
                  <div className="flex items-center justify-between gap-3 p-3.5">
                    <span className="min-w-0"><span className="display block truncate text-[22px]">{p.displayName}</span><span className="font-mono text-[13px] font-extrabold text-ink/50">${p.ticker}{p.coin?.preview ? ' · preview' : ''}</span></span>
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink text-white transition-transform duration-300 group-hover:translate-x-1"><ArrowRight className="size-4" /></span>
                  </div>
                </Link>
              </li>
            </Reveal>
          ))}
        </ul>
      ) : (
        <div className="glass mt-10 grid items-center gap-6 overflow-hidden rounded-[34px] p-6 sm:p-10 md:grid-cols-[minmax(0,1fr)_280px]">
          <div>
            <p className="lab">{people.isLoading ? 'Loading' : 'Empty, for now'}</p>
            <h2 className="display mt-4 text-[34px] sm:text-[44px]">Nobody is live yet.</h2>
            <p className="mt-3 max-w-lg text-[16.5px] font-medium leading-relaxed text-ink/60">The first 100 people get a Genesis number. Number 001 is open right now.</p>
            <Link to="/tokenize" className="press btn mt-7 min-h-12 px-6 text-[15px]">Be number 001<ArrowRight className="size-4" /></Link>
          </div>
          <div className="mirror relative h-[280px] overflow-hidden rounded-[26px]"><PointCloud src="/models/human.json" mode="wire" size={1.4} speed={0.5} /></div>
        </div>
      )}
    </div>
  );
}

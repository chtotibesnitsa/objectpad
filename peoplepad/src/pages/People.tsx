import { Link } from 'react-router-dom';
import { ScanFace } from 'lucide-react';
import { useSession } from '@/lib/session';
import { Board } from '@/components/Board';

export default function People() {
  const { status } = useSession();
  return (
    <div className="page pb-10 pt-8 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="display text-[40px] sm:text-[52px]">People</h1>
          <p className="mt-2 text-[16.5px] font-medium text-ink/75">{status && status.people > 0 ? `${status.people} ${status.people === 1 ? 'person is' : 'people are'} live. Each page was started by the person on it.` : 'Every page here is started by the person on it.'}</p>
        </div>
        <Link to="/tokenize" className="press cta-hero min-h-12 px-5 text-[15px]"><ScanFace className="size-[18px]" />Add myself</Link>
      </div>
      <Board search className="mt-8" />
    </div>
  );
}

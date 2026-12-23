import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { PointCloud } from '@/three/PointCloud';

export default function NotFound() {
  return (
    <div className="page flex min-h-[70vh] flex-col items-center justify-center text-center">
      <div className="relative size-[220px]"><PointCloud src="/models/human.json" mode="noise" size={1.4} speed={0.3} /></div>
      <p className="lab mt-2">404</p>
      <h1 className="display mt-4 text-[44px] sm:text-[56px]">Nobody here.</h1>
      <p className="mt-3 max-w-md text-[16.5px] font-medium text-ink/60">That page does not exist.</p>
      <Link to="/" className="press btn mt-7 min-h-12 px-6 text-[15px]">Back home<ArrowRight className="size-4" /></Link>
    </div>
  );
}

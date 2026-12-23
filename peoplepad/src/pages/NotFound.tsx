import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="page flex min-h-[64vh] flex-col items-center justify-center text-center">
      <p className="tnum display text-[96px] text-ink/15">404</p>
      <h1 className="display mt-2 text-[36px]">Nobody lives here.</h1>
      <p className="mt-3 max-w-md text-[16px] font-medium text-ink/75">That page does not exist, or the person on it withdrew.</p>
      <Link to="/people" className="press cta-hero mt-7 min-h-12 px-6 text-[15px]">See who is live<ArrowRight className="size-4" /></Link>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ERRORS } from '@shared/types';
import { setToken } from '@/lib/api';
import { useSession } from '@/lib/session';
import { Liquid, Mark, Spinner } from '@/components/ui';

/** Landing page for the X sign-in redirect. The session token arrives in the URL fragment, which never reaches a server. */
export default function AuthX() {
  const navigate = useNavigate(); const { refresh } = useSession(); const [error, setError] = useState<string | null>(null); const ran = useRef<boolean>(false);
  useEffect(() => {
    if (ran.current) return; ran.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1)); const token = params.get('token'); const code = params.get('error');
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) { setError(ERRORS[code ?? ''] ?? ERRORS.X_FAILED); return; }
    setToken(token);
    const back = params.get('return') ?? '/'; const safe = back.startsWith('/') && !back.startsWith('//') ? back : '/';
    void refresh().finally(() => navigate(safe, { replace: true }));
  }, [navigate, refresh]);
  return (
    <div className="page flex min-h-dvh items-center justify-center">
      <Liquid className="w-full max-w-md rounded-[34px] p-8 text-center">
        <Mark size={56} className="mx-auto" />
        {error ? (<><h1 className="display mt-5 text-[28px]">X sign-in did not finish</h1><p className="mt-3 text-[15.5px] font-medium text-ink/60">{error}</p><Link to="/" className="press btn mt-6 min-h-12 px-6 text-[15px]">Back to PeoplePad</Link></>)
          : <p role="status" className="eyebrow mt-6 flex items-center justify-center gap-2.5 text-ink/55"><Spinner />Signing you in</p>}
      </Liquid>
    </div>
  );
}

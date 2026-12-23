import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import Home from '@/pages/Home';

const Tokenize = lazy(() => import('@/pages/Tokenize'));
const People = lazy(() => import('@/pages/People'));
const Person = lazy(() => import('@/pages/Person'));
const Invite = lazy(() => import('@/pages/Invite'));
const InviteAnswer = lazy(() => import('@/pages/InviteAnswer'));
const AuthX = lazy(() => import('@/pages/AuthX'));
const Docs = lazy(() => import('@/pages/Docs'));
const NotFound = lazy(() => import('@/pages/NotFound'));

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) { document.getElementById(hash.slice(1))?.scrollIntoView(); return; }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

const Loading = () => <div className="page flex min-h-[60vh] items-center justify-center"><span role="status" className="eyebrow text-ink/75">Loading<span className="build-dots" /></span></div>;

export default function App() {
  return (
    <Layout>
      <ScrollToTop />
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/tokenize" element={<Tokenize />} />
          <Route path="/people" element={<People />} />
          <Route path="/p/:slug" element={<Person />} />
          <Route path="/invite" element={<Invite />} />
          <Route path="/i/:token" element={<InviteAnswer />} />
          <Route path="/auth/x" element={<AuthX />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </Layout>
  );
}

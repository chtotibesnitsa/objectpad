import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@/lib/perf';
import './index.css';
import { SessionProvider } from '@/lib/session';
import { ToastProvider } from '@/components/ui';
import { FRAMED } from '@/lib/asset';
import App from './App';

// Inside an embedded frame the address bar is not ours, so routes live in memory there.
const Router = FRAMED ? MemoryRouter : BrowserRouter;
const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <Router>
        <ToastProvider>
          <SessionProvider>
            <App />
          </SessionProvider>
        </ToastProvider>
      </Router>
    </QueryClientProvider>
  </StrictMode>,
);

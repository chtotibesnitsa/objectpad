import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Connect, Plugin } from 'vite';
import { createApp } from './core/app.ts';
import { memoryStore } from './adapters/memory.ts';
import { seedPreview } from './core/seed.ts';
import { previewUrl } from './core/sim.ts';

/**
 * Local preview backend: serves /api/* and /media/* from the same handler production uses, with an in-memory store
 * saved under .data/. AI, 3D and launches are simulated here unless real keys are set in the environment. It runs under
 * both `vite` (dev) and `vite preview` (the production build), never on the deployed site.
 */
export function previewApi(): Plugin {
  const attach = (server: { config: { root: string; logger: { error(message: string): void } }; middlewares: Connect.Server }): void => {
      const dir = join(server.config.root, '.data'); const file = join(dir, 'store.json');
      const keep = process.env.PP_DEV_PERSIST !== '0';
      const store = memoryStore(keep ? { load: () => (existsSync(file) ? readFileSync(file, 'utf8') : null), save: data => { mkdirSync(dir, { recursive: true }); writeFileSync(file, data); } } : undefined, previewUrl);
      const seeded = (process.env.PP_SEED === '0' ? Promise.resolve() : seedPreview(store)).catch(error => server.config.logger.error(String(error)));
      const app = createApp(store, { PP_MOCK: '1', ...process.env });
      server.middlewares.use(async (req, res, next) => {
        const path = req.url ?? '/';
        try {
          if (path.startsWith('/media/')) {
            const key = decodeURIComponent(path.slice(7).split('?')[0]);
            const blob = await store.blobGet('public', key); if (!blob) { res.statusCode = 404; res.end(); return; }
            res.setHeader('Content-Type', blob.contentType); res.setHeader('Cache-Control', 'public, max-age=3600'); res.end(Buffer.from(blob.bytes)); return;
          }
          if (!path.startsWith('/api/') && path !== '/api') { next(); return; }
          await seeded;
          const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(chunk as Buffer);
          const headers = new Headers(); for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
          const method = req.method ?? 'GET';
          const response = await app(new Request(`http://${req.headers.host ?? 'localhost'}${path}`, { method, headers, body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.concat(chunks) }));
          res.statusCode = response.status; response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (error) { server.config.logger.error(String(error)); res.statusCode = 500; res.end('{"error":"INTERNAL"}'); }
      });
  };
  return { name: 'peoplepad-preview-api', configureServer: attach, configurePreviewServer: attach };
}

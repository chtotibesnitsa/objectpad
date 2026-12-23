# PeoplePad

Tokenize yourself: scan your face, get a portrait, a cartoon, a 3D double and your own coin on Solana, created on
pump.fun by your own wallet.

- `src/` React 19, Vite, Tailwind. Pages: home, `/tokenize`, `/people`, `/p/:slug`, `/invite`, `/i/:token`, `/docs`.
- `server/core/` the API as one dependency-free `fetch` handler. `server/adapters/` storage (memory, Supabase).
- `server/shared/` types and rules used by both sides (fee split maths, tickers, error messages).
- `supabase/` the edge function entry and the database migration.

One rule shapes the whole product: only you can tokenize you. A profile, image, 3D model or coin of a person exists
only after that person signed in and agreed. Inviting someone creates a link and nothing else.

See [DEPLOY.md](./DEPLOY.md) to run or ship it.

# PeoplePad

Put yourself on the market: scan your face, get a portrait, a cartoon, a 3D double and your own coin on Solana, created on
pump.fun by your own wallet.

- `src/` React 19, Vite, Tailwind. Pages: home, `/tokenize`, `/people`, `/p/:slug`, `/invite`, `/i/:token`, `/docs`.
- `server/core/` the API as one dependency-free `fetch` handler. `server/adapters/` storage (memory, Supabase).
- `server/shared/` types and rules used by both sides (fee split maths, tickers, error messages).
- `supabase/` the edge function entry and the database migration.
- `src/lib/local.ts` runs the same API inside the browser for preview builds (`VITE_PP_LOCAL=1`).

The look is light and plain on purpose: white pages, black type (Host Grotesk), people's photos for colour, flat cards
with hairline borders. No WebGL on the home page; the only 3D is the model viewer, loaded when someone opens it.

One rule shapes the whole product: only you can tokenize you. A profile, image, 3D model or coin of a person exists
only after that person signed in and agreed. Inviting someone creates a link and nothing else.

See [DEPLOY.md](./DEPLOY.md) to run or ship it.

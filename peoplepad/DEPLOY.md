# PeoplePad: running and deploying

PeoplePad lives in this folder. The old ObjectPad site (`web-handlesend/`) and its Vercel project are untouched.

## Run it locally

```
cd peoplepad
bun install
bun run dev          # http://127.0.0.1:8090
```

`bun run dev` (and `bun run build && bun run preview`) include a preview backend: the same API code that runs in
production, with an in-memory store. Images, 3D and launches are simulated, a banner says so, and the sign-in sheet
offers a throwaway "Preview wallet". Nothing in preview mode touches Solana.

On a preview build the board is seeded with sixteen invented people (`server/core/seed.ts`, photos in
`public/people/`) and their markets are simulated (`server/core/sim.ts`). The site says so on the board and on every
chart. None of that code runs when `PP_MOCK` is off.

## A preview link with no backend

```
VITE_PP_LOCAL=1 bun run build     # dist/ is a static site that carries the preview backend in the browser tab
```

That build can be put on any static host. Every pull request gets one on Vercel automatically (the `preview` job in
`.github/workflows/peoplepad.yml`), and the link appears on the pull request as the check "PeoplePad preview". It needs
only the `VERCEL_TOKEN` repository secret and is skipped until that exists. Data lives in the tab: a reload starts over,
and an invitation link cannot be opened from another browser.

`VITE_PP_FRAME=1` on top of that makes a build that runs inside an embedded frame (relative paths, routing in memory,
photo upload in place of the camera).

```
bun run typecheck    # web app and server
bun run test         # API tests (node 22.6+)
bun run build        # production web build into dist/
bun run build:edge   # bundles the API into supabase/functions/pp/index.js
```

## How production fits together

| Part | Where | Notes |
| --- | --- | --- |
| Web app | Vercel project `peoplepad` (root `peoplepad/`) | Built in GitHub Actions, uploaded prebuilt. No Vercel build minutes. |
| API | Supabase Edge Function `pp` | `server/core` behind `supabase/functions/pp/index.ts`. Deploy with JWT verification off: the API does its own sign-in. |
| Data | Supabase Postgres, tables `pp_docs` and `pp_hits` | `supabase/migrations/0001_peoplepad.sql`. Row level security on, no policies: only the function reads or writes. |
| Files | Supabase Storage | `pp-private` (source photos) and `pp-public` (generated images and 3D models). |
| Coins | pump.fun | The person's wallet signs. The server never holds a key. |

The browser only ever talks to its own origin. `vercel.json` forwards `/api/*` to the function and `/media/*` to the
public bucket, so the Supabase address is never shown.

## One-time setup

1. Create the Supabase project, run the migration, deploy the function `pp`.
2. Put the project ref in `vercel.json` in place of `REPLACE_WITH_SUPABASE_REF` (two lines).
3. Add the repository secret `VERCEL_TOKEN` (a token for the Vercel team that will own the site).
4. Set the function secrets below in Supabase.
5. Run the `PeoplePad` workflow from the Actions tab, or merge to `main` (production).

## Function secrets

Required before anyone can finish the flow:

| Name | What it is |
| --- | --- |
| `PP_ORIGIN` | The public site address, for example `https://peoplepad.fun`. Used in sign-in messages, X sign-in and coin metadata. |
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway key. Photo screening and the three generated images. |
| `MESHY_API_KEY` | Meshy key for the 3D double. AI Gateway has no 3D models. |
| `SOLANA_RPC_URL` | A paid mainnet RPC (Helius or similar). Used to confirm launch and fee-split transactions. |
| `PP_LAUNCH_ENABLED` | `true` to allow launches. Anything else keeps the launch button off. |

Recommended:

| Name | What it is |
| --- | --- |
| `X_CLIENT_ID`, `X_CLIENT_SECRET` | X OAuth 2.0 app with callback `<PP_ORIGIN>/api/auth/x/callback`. Needed for invitations. |
| `PINATA_JWT` | Pins coin metadata and the coin picture to IPFS. Without it, metadata is served from `<PP_ORIGIN>/api/meta/…`. |
| `PP_PLATFORM_WALLET` | Treasury wallet. When set, it receives `PP_PLATFORM_BPS` of creator fees through pump.fun fee sharing. |
| `PP_PLATFORM_BPS` | Treasury share in basis points. Default 1000 (10%), maximum 2000. |
| `PP_TREASURY_KEY` | Secret key of the wallet that pays for launches (base58, 64 bytes, or a 32 byte seed). When set, each person can ask once for `PP_SPONSOR_SOL` to be sent to their wallet before they launch. Keep only what you are willing to hand out in this wallet. Never commit it. |
| `PP_SPONSOR_SOL` | SOL sent per person. Default 0.03, limited to 0.005 to 0.2. |
| `PP_SPONSORS_PER_DAY` | Daily cap on treasury-paid launches. Default 50. |
| `PP_CALLOUTS` | Comma list of X handles shown on the call-out board before anyone calls them, for example `handle_one,handle_two`. A call-out is a handle and a count only. |
| `VITE_PP_LOCAL`, `VITE_PP_SEED`, `VITE_PP_CALLOUTS` | Build settings for a preview with no backend: `VITE_PP_LOCAL=1` runs the API in the browser tab, `VITE_PP_SEED=0` leaves the sample people out, and `VITE_PP_CALLOUTS` is the comma list of featured handles. The build saves their public X pictures into `public/callouts/` (`scripts/fetch-avatars.mjs`). |
| `PP_SESSION_SECRET` | 32+ random characters. If unset, one is generated and stored in the database. |
| `PP_OPERATORS` | Comma-separated wallet addresses allowed to read reports and hide pages. |
| `PP_COIN_MINT`, `PP_COIN_SYMBOL`, `PP_X_URL` | The PeoplePad coin and X account, shown in the header and footer. |

Optional tuning: `PP_IMAGE_MODEL`, `PP_VISION_MODEL`, `PP_MESHY_MODEL`, `PP_USER_DAILY_IMAGES`, `PP_DAILY_IMAGES`,
`PP_DAILY_MODELS`. Never set `PP_MOCK` in production.

## What each real launch costs the platform

Per person, at default settings: 3 image generations and 1 photo check per photo through AI Gateway, and one Meshy
build (`meshy-6-lite`, 15 credits; each person may rebuild twice). Daily caps are the `PP_DAILY_*` settings. The Solana
fee for creating the coin is paid by the person's wallet.

## Not verified yet

- The Supabase adapter and the function have not run against a real project.
- pump.fun and Solana mainnet calls were written from pump.fun's published API reference and could not be reached from
  the build machine. The first real launch should be done with a small wallet before the site is announced.
- X sign-in needs a real X app to test.
- The treasury transfer is checked byte for byte against `@solana/web3.js` in the tests, but it has not been sent on
  mainnet. Try it once with a small balance first.

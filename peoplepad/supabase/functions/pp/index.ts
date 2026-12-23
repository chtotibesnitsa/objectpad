// PeoplePad API on Supabase Edge Functions. Built into one file with `bun run build:edge`.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform; every other secret is set in the dashboard.
import { createApp } from '../../../server/core/app.ts';
import { supabaseStore } from '../../../server/adapters/supabase.ts';

declare const Deno: { env: { toObject(): Record<string, string> }; serve(handler: (request: Request) => Promise<Response>): void };

const env = Deno.env.toObject();
const store = supabaseStore(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, env.PP_MEDIA_BASE || `${env.SUPABASE_URL}/storage/v1/object/public/pp-public`);
Deno.serve(createApp(store, env));

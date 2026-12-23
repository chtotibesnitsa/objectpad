// Bundles the API into a single dependency-free file for the Supabase Edge Function.
import { build } from 'esbuild';
await build({ entryPoints: ['supabase/functions/pp/index.ts'], outfile: 'supabase/functions/pp/index.js', bundle: true, format: 'esm', platform: 'neutral', target: 'es2022', minify: process.argv.includes('--minify'), legalComments: 'none' });
console.log('built supabase/functions/pp/index.js');

import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { previewApi } from './server/dev.ts';

/** Heavy libraries only some screens need: kept out of the first download so phones start fast. */
const THREE = /node_modules[\\/](three|three-stdlib|@react-three|troika-[^\\/]+|maath|camera-controls|meshline|stats-gl|detect-gpu|@monogrid|@mediapipe|its-fine|suspend-react|react-reconciler|react-use-measure|tunnel-rat|zustand)[\\/]/;
const SOLANA = /node_modules[\\/](@solana|@noble|bn\.js|bs58|base-x|borsh|buffer|superstruct|rpc-websockets|jayson|@swc|eventemitter3|safe-buffer|text-encoding-utf-8|bigint-buffer|buffer-layout|@solana-program)[\\/]/;

const FRAME = process.env.VITE_PP_FRAME === '1';
/** A framed preview is published as a page of its own, which wants a one-line summary in the head. */
const SUMMARY = 'PeoplePad is a preview of a launchpad where a person turns themselves into a coin on Solana. Browse a board of people with a photo, ticker, price change and chart, open a person, or walk the six steps to tokenize yourself: sign in, agree, add a photo, generate a portrait set and a 3D model, set up a coin and launch. It is a light, clean product UI built around photo cards. Every person shown is invented, and markets and launches are simulated.';
const framedHead: Plugin = {
  name: 'pp-framed-head',
  transformIndexHtml: html => (FRAME ? html.replace('</title>', `</title>\n    <meta name="claude:search" content="${SUMMARY}" />`).replace(', viewport-fit=cover', '') : html),
};

export default defineConfig({
  // A build for an embedded frame cannot assume it sits at the site root.
  base: FRAME ? './' : '/',
  server: { host: '127.0.0.1', port: 8090 },
  plugins: [react(), previewApi(), framedHead],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src'), '@shared': path.resolve(import.meta.dirname, './server/shared') } },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        codeSplitting: {
          minSize: 40_000,
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run|@tanstack|lucide-react|clsx|tailwind-merge)[\\/]/, priority: 50 },
            { name: 'vision', test: /node_modules[\\/]@mediapipe[\\/]/, priority: 40 },
            { name: 'three', test: THREE, priority: 30 },
            { name: 'solana', test: SOLANA, priority: 20 },
          ],
        },
      },
    },
  },
});

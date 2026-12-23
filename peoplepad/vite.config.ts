import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { previewApi } from './server/dev.ts';

/** Heavy libraries only some screens need: kept out of the first download so phones start fast. */
const THREE = /node_modules[\\/](three|three-stdlib|@react-three|troika-[^\\/]+|maath|camera-controls|meshline|stats-gl|detect-gpu|@monogrid|@mediapipe|its-fine|suspend-react|react-reconciler|react-use-measure|tunnel-rat|zustand)[\\/]/;
const SOLANA = /node_modules[\\/](@solana|@noble|bn\.js|bs58|base-x|borsh|buffer|superstruct|rpc-websockets|jayson|@swc|eventemitter3|safe-buffer|text-encoding-utf-8|bigint-buffer|buffer-layout|@solana-program)[\\/]/;

export default defineConfig({
  server: { host: '127.0.0.1', port: 8090 },
  plugins: [react(), previewApi()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src'), '@shared': path.resolve(import.meta.dirname, './server/shared') } },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        advancedChunks: {
          minSize: 40_000,
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@remix-run|@tanstack|lucide-react|clsx|tailwind-merge)[\\/]/, priority: 50 },
            { name: 'vision', test: /node_modules[\\/]@mediapipe[\\/]/, priority: 40 },
            // The home page's liquid face needs the three.js core only; the model viewer's helpers load with the pages that use it.
            { name: 'three-core', test: /node_modules[\\/]three[\\/](build|src)[\\/]/, priority: 35 },
            { name: 'three', test: THREE, priority: 30 },
            { name: 'solana', test: SOLANA, priority: 20 },
          ],
        },
      },
    },
  },
});

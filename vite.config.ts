import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { BASE_PATH } from './src/core/deploy';
import { pwaPlugin } from './src/core/pwa/vite-plugin';

// GitHub Pages serves the app under /mustrain/. The service worker (T03)
// uses the same path as its scope (SW_SCOPE); both read BASE_PATH.
export default defineConfig({
  base: BASE_PATH,
  plugins: [svelte(), pwaPlugin()],
  // Tests mount components, so resolve Svelte's browser build.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : {},
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'tools/**/*.test.mjs'],
  },
});

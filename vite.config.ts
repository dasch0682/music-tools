import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { BASE_PATH } from './src/core/deploy';

// GitHub Pages serves the app under /mustrain/. The service worker (T03)
// must use the same path as its scope; both read BASE_PATH.
export default defineConfig({
  base: BASE_PATH,
  plugins: [svelte()],
  // Tests mount components, so resolve Svelte's browser build.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : {},
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'tools/**/*.test.mjs'],
  },
});

import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { BASE_PATH } from './src/core/deploy';
import { pwaPlugin } from './src/core/pwa/vite-plugin';

// Playwright only (`webServer.env` in playwright.config.ts): also build the test harness page
// `e2e/harness/data.html`. The deployed build never contains it.
const withHarness = process.env.MUSTRAIN_E2E_HARNESS === '1';

// GitHub Pages serves the app under /mustrain/. The service worker (T03)
// uses the same path as its scope (SW_SCOPE); both read BASE_PATH.
export default defineConfig({
  base: BASE_PATH,
  plugins: [svelte(), pwaPlugin()],
  build: withHarness
    ? {
        rollupOptions: {
          input: {
            main: resolve(import.meta.dirname, 'index.html'),
            harness: resolve(import.meta.dirname, 'e2e/harness/data.html'),
          },
        },
      }
    : {},
  // Tests mount components, so resolve Svelte's browser build.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : {},
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts', 'tools/**/*.test.mjs'],
  },
});

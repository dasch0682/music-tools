import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readFileSync } from 'node:fs';
import { BASE_PATH } from './src/core/deploy';
import { pwaPlugin } from './src/core/pwa/vite-plugin';

// Playwright only (`webServer.env` in playwright.config.ts): also build the test harness pages
// `e2e/harness/data.html` and `e2e/harness/player.html`. The deployed build never contains them.
const withHarness = process.env.MUSTRAIN_E2E_HARNESS === '1';

// App version for settings payloads (T27): from package.json, replaced at build time.
const appVersion = (
  JSON.parse(readFileSync(resolve(import.meta.dirname, 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

// GitHub Pages serves the app under /mustrain/. The service worker (T03)
// uses the same path as its scope (SW_SCOPE); both read BASE_PATH.
export default defineConfig({
  base: BASE_PATH,
  define: { __APP_VERSION__: JSON.stringify(appVersion) },
  plugins: [svelte(), pwaPlugin()],
  build: withHarness
    ? {
        rollupOptions: {
          input: {
            main: resolve(import.meta.dirname, 'index.html'),
            harness: resolve(import.meta.dirname, 'e2e/harness/data.html'),
            player: resolve(import.meta.dirname, 'e2e/harness/player.html'),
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

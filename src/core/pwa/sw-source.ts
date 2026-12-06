import { BASE_PATH } from '../deploy';

export const CACHE_PREFIX = 'mustrain-precache-';

export interface ServiceWorkerOptions {
  /** Changes whenever any precached file changes; names the cache. */
  version: string;
  /** Files to precache, relative to the base path (no leading slash), e.g. `assets/index-abc.js`. */
  files: readonly string[];
}

/**
 * Source text of the service worker. Generated at build time (see `vite.config.ts`) because it
 * embeds the list of built files.
 *
 * - Precaches every built file and the app shell, so the app works offline after the first load.
 * - A new version installs in the background and waits; it only takes over when the page sends
 *   `SKIP_WAITING` (the user accepted the update prompt), so a running session is never replaced
 *   under the user.
 * - Only caches whose name starts with CACHE_PREFIX are touched; user data (storage) is never.
 */
export function buildServiceWorkerSource({ version, files }: ServiceWorkerOptions): string {
  const urls = [BASE_PATH, ...files.map((f) => BASE_PATH + f)];
  return `// Generated at build time. Do not edit.
const BASE_PATH = ${JSON.stringify(BASE_PATH)};
const CACHE_PREFIX = ${JSON.stringify(CACHE_PREFIX)};
const CACHE = CACHE_PREFIX + ${JSON.stringify(version)};
const PRECACHE = ${JSON.stringify(urls)};

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE_PATH)) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      if (request.mode === 'navigate') {
        const shell = await cache.match(BASE_PATH);
        if (shell) return shell;
      }
      return fetch(request);
    }),
  );
});
`;
}

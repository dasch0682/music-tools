import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { BASE_PATH } from '../deploy';
import { buildServiceWorkerSource, CACHE_PREFIX } from './sw-source';

type Listener = (event: unknown) => void;

/** Runs the generated worker against a tiny fake of the service-worker globals. */
function run(version: string, files: string[], existing: Record<string, string[]> = {}) {
  const listeners: Record<string, Listener> = {};
  const stores = new Map<string, Set<string>>(
    Object.entries(existing).map(([k, v]) => [k, new Set(v)]),
  );
  const calls = { skipWaiting: 0, claim: 0, network: [] as string[] };
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Set());
      const store = stores.get(name) as Set<string>;
      return {
        addAll: async (urls: string[]) => urls.forEach((u) => store.add(u)),
        match: async (req: string | { url: string }) => {
          const url = typeof req === 'string' ? req : req.url;
          const path = new URL(url, 'https://x.test').pathname;
          return store.has(path) ? `cached:${path}` : undefined;
        },
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (k: string) => stores.delete(k),
  };
  const self = {
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: () => calls.skipWaiting++,
    clients: { claim: async () => void calls.claim++ },
    location: { origin: 'https://x.test' },
  };
  vm.runInNewContext(buildServiceWorkerSource({ version, files }), {
    self,
    caches,
    URL,
    fetch: async (r: { url: string }) => {
      calls.network.push(r.url);
      return 'network';
    },
  });
  const waitable = async (type: string, event: Record<string, unknown> = {}) => {
    let p: Promise<unknown> = Promise.resolve();
    listeners[type]?.({ ...event, waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  const fetchEvent = async (url: string, mode = 'cors', method = 'GET') => {
    let result: Promise<unknown> | undefined;
    listeners.fetch?.({
      request: { url: `https://x.test${url}`, mode, method },
      respondWith: (p: Promise<unknown>) => (result = p),
    });
    return result === undefined ? 'passthrough' : await result;
  };
  return { stores, calls, waitable, fetchEvent, listeners };
}

describe('service worker', () => {
  const files = ['index.html', 'assets/app.js'];

  it('precaches the shell and every built file under the base path', async () => {
    const sw = run('v1', files);
    await sw.waitable('install');
    expect([...(sw.stores.get(CACHE_PREFIX + 'v1') ?? [])].sort()).toEqual(
      [BASE_PATH, `${BASE_PATH}index.html`, `${BASE_PATH}assets/app.js`].sort(),
    );
  });

  it('serves precached files and the app shell for navigations with no network', async () => {
    const sw = run('v1', files);
    await sw.waitable('install');
    expect(await sw.fetchEvent(`${BASE_PATH}assets/app.js`)).toBe(
      `cached:${BASE_PATH}assets/app.js`,
    );
    expect(await sw.fetchEvent(`${BASE_PATH}some/route`, 'navigate')).toBe(`cached:${BASE_PATH}`);
    expect(sw.calls.network).toEqual([]);
  });

  it('ignores other origins paths and non-GET requests', async () => {
    const sw = run('v1', files);
    await sw.waitable('install');
    expect(await sw.fetchEvent('/other/x.js')).toBe('passthrough');
    expect(await sw.fetchEvent(`${BASE_PATH}assets/app.js`, 'cors', 'POST')).toBe('passthrough');
  });

  it('does not take over by itself: it waits for SKIP_WAITING', async () => {
    const sw = run('v2', files);
    await sw.waitable('install');
    expect(sw.calls.skipWaiting).toBe(0);
    sw.listeners.message?.({ data: { type: 'SKIP_WAITING' } });
    expect(sw.calls.skipWaiting).toBe(1);
    sw.listeners.message?.({ data: { type: 'other' } });
    expect(sw.calls.skipWaiting).toBe(1);
  });

  it('on activate deletes only older precache caches, never other storage', async () => {
    const sw = run('v2', files, {
      [CACHE_PREFIX + 'v1']: [],
      [CACHE_PREFIX + 'v2']: [],
      'mustrain-user-data': ['keep'],
    });
    await sw.waitable('activate');
    expect([...sw.stores.keys()].sort()).toEqual([CACHE_PREFIX + 'v2', 'mustrain-user-data']);
    expect(sw.calls.claim).toBe(1);
  });
});

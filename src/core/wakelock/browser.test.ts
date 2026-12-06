import { describe, expect, it, vi } from 'vitest';
import { createBrowserWakeLockPort, isWakeLockSupported, type WakeLockHost } from './browser';
import { createWakeLockController } from './controller';

function fakeHost(opts: { supported?: boolean; refuse?: boolean } = {}) {
  const listeners = new Set<() => void>();
  const sentinels: { released: boolean; release: () => Promise<void> }[] = [];
  const doc = {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_: string, fn: () => void) => void listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => void listeners.delete(fn),
  };
  const request = vi.fn(async () => {
    if (opts.refuse) throw new DOMException('no', 'NotAllowedError');
    const s = {
      released: false,
      release: async () => {
        s.released = true;
      },
    };
    sentinels.push(s);
    return s;
  });
  const host = {
    navigator: opts.supported === false ? {} : { wakeLock: { request } },
    document: doc,
  } as unknown as WakeLockHost;
  return {
    host,
    request,
    sentinels,
    listeners,
    /** What a browser does when the page is hidden: drops the lock. */
    hide: () => {
      doc.visibilityState = 'hidden';
      sentinels.forEach((s) => (s.released = true));
      listeners.forEach((fn) => fn());
    },
    show: async () => {
      doc.visibilityState = 'visible';
      listeners.forEach((fn) => fn());
      await Promise.resolve();
      await Promise.resolve();
    },
  };
}

describe('browser wake lock port', () => {
  it('detects support', () => {
    expect(isWakeLockSupported(fakeHost().host)).toBe(true);
    expect(isWakeLockSupported(fakeHost({ supported: false }).host)).toBe(false);
  });

  it('resolves null when unsupported or refused', async () => {
    expect(
      await createBrowserWakeLockPort(fakeHost({ supported: false }).host).acquire(),
    ).toBeNull();
    expect(await createBrowserWakeLockPort(fakeHost({ refuse: true }).host).acquire()).toBeNull();
  });

  it('requests a screen lock and releases it', async () => {
    const f = fakeHost();
    const release = await createBrowserWakeLockPort(f.host).acquire();
    expect(f.request).toHaveBeenCalledWith('screen');
    release?.();
    expect(f.sentinels[0]?.released).toBe(true);
    expect(f.listeners.size).toBe(0);
  });

  it('re-acquires after the page was hidden and is visible again', async () => {
    const f = fakeHost();
    const release = await createBrowserWakeLockPort(f.host).acquire();
    f.hide();
    expect(f.request).toHaveBeenCalledTimes(1);
    await f.show();
    expect(f.request).toHaveBeenCalledTimes(2);
    expect(f.sentinels[1]?.released).toBe(false);
    release?.();
    expect(f.sentinels[1]?.released).toBe(true);
  });

  it('does not re-acquire after release, nor while hidden', async () => {
    const f = fakeHost();
    const release = await createBrowserWakeLockPort(f.host).acquire();
    f.hide(); // hidden: no request
    expect(f.request).toHaveBeenCalledTimes(1);
    release?.();
    await f.show();
    expect(f.request).toHaveBeenCalledTimes(1);
  });

  it('works under the controller: tool shown holds the lock, leaving releases it', async () => {
    const f = fakeHost();
    const c = createWakeLockController(createBrowserWakeLockPort(f.host));
    c.setToolShown(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(f.sentinels.filter((s) => !s.released)).toHaveLength(1);
    c.setToolShown(false);
    expect(f.sentinels.filter((s) => !s.released)).toHaveLength(0);
    c.dispose();
  });
});

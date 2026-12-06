import type { WakeLockPort } from './types';

/** The parts of `Navigator` / `Document` the port uses (so tests can pass fakes). */
export interface WakeLockSentinelLike {
  readonly released: boolean;
  release(): Promise<void>;
}
export interface WakeLockHost {
  navigator: { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } };
  document: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
}

/**
 * Whether the Wake Lock API exists in this browser. Which browsers and versions have it is NOT
 * verified here (unknown, to be checked on real devices); the port degrades to "no lock".
 */
export function isWakeLockSupported(
  host: Pick<WakeLockHost, 'navigator'> = globalThis as unknown as WakeLockHost,
): boolean {
  return typeof host.navigator?.wakeLock?.request === 'function';
}

/**
 * Real port on the browser Wake Lock API (`navigator.wakeLock`), with feature detection.
 * Unsupported or refused (e.g. low battery, not visible) resolves `null`; the controller then
 * simply tries again on the next user input. The browser drops the lock whenever the page is
 * hidden; while the controller still wants it, the port asks again when the page is visible.
 */
export function createBrowserWakeLockPort(
  host: WakeLockHost = globalThis as unknown as WakeLockHost,
): WakeLockPort {
  return {
    acquire: async () => {
      const api = isWakeLockSupported(host) ? host.navigator.wakeLock : undefined;
      if (!api) return null;
      let sentinel: WakeLockSentinelLike;
      try {
        sentinel = await api.request('screen');
      } catch {
        return null;
      }
      let current: WakeLockSentinelLike = sentinel;
      let released = false;
      let requesting = false;

      const reacquire = async () => {
        if (released || requesting || host.document.visibilityState !== 'visible') return;
        if (!current.released) return;
        requesting = true;
        try {
          const next = await api.request('screen');
          if (released) void next.release().catch(() => undefined);
          else current = next;
        } catch {
          // Refused: the next user input goes through the controller again.
        } finally {
          requesting = false;
        }
      };
      host.document.addEventListener('visibilitychange', reacquire);

      return () => {
        if (released) return;
        released = true;
        host.document.removeEventListener('visibilitychange', reacquire);
        void current.release().catch(() => undefined);
      };
    },
  };
}

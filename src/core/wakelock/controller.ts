import { wakeLockTimeoutMinutes } from './settings';
import type { WakeLockController, WakeLockPort } from './types';

/** Pure wake-lock logic (see `types.ts`). Uses `setTimeout`; the port does the real locking. */
export function createWakeLockController(
  port: WakeLockPort,
  timeoutMinutes: number = wakeLockTimeoutMinutes.default,
): WakeLockController {
  let toolShown = false;
  let enabled = true;
  let idle = false;
  let minutes = timeoutMinutes;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let release: (() => void) | null = null;
  let pending = false;

  const wanted = () => enabled && toolShown && !idle;

  const sync = () => {
    if (wanted() && !release && !pending) {
      pending = true;
      void port.acquire().then((r) => {
        pending = false;
        // Refused / unsupported: no retry loop; the next user input tries again.
        if (!r) return;
        if (wanted()) release = r;
        else r();
      });
    } else if (!wanted() && release) {
      release();
      release = null;
    }
  };

  const restartTimer = () => {
    clearTimeout(timer);
    idle = false;
    if (toolShown) {
      timer = setTimeout(() => {
        idle = true;
        sync();
      }, minutes * 60_000);
    }
  };

  return {
    get wanted() {
      return wanted();
    },
    setToolShown: (shown) => {
      toolShown = shown;
      restartTimer();
      sync();
    },
    userInput: () => {
      restartTimer();
      sync();
    },
    setTimeoutMinutes: (m) => {
      minutes = m;
      restartTimer();
      sync();
    },
    setEnabled: (on) => {
      enabled = on;
      sync();
    },
    dispose: () => {
      clearTimeout(timer);
      toolShown = false;
      sync();
    },
  };
}

/** STUB port: always grants, locks nothing. T14 replaces it with `navigator.wakeLock`. */
export function createStubWakeLockPort(): WakeLockPort & { readonly held: number } {
  let held = 0;
  return {
    get held() {
      return held;
    },
    acquire: async () => {
      held++;
      return () => void held--;
    },
  };
}

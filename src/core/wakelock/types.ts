/**
 * Screen wake lock (owner decision on PR #44; real browser binding is T14, #14). SPEC §8.
 *
 * - The SHELL holds the lock while any tool tab is shown. Tools do not request it.
 * - Inactivity = no user input (pointer, touch, key, incl. foot-pedal keys) for the timeout
 *   (`core.wakeLock.timeoutMinutes`, app setting, default 10 min). Then the lock is released.
 * - After a release, the next user input re-acquires it while a tool tab is still shown.
 * - Availability (on/off) comes from the cascade like the other hands-free controls (T14).
 */

/** Platform side, so the logic runs without the real Wake Lock API (tests, CI). */
export interface WakeLockPort {
  /** Ask for the lock; resolves a release function, or null if refused / unsupported. */
  acquire(): Promise<(() => void) | null>;
}

export interface WakeLockController {
  /** True while the lock is wanted (tool tab shown, enabled, input within the timeout). */
  readonly wanted: boolean;
  /** The shell calls this when a tool tab is shown (true) or left for a non-tool screen. */
  setToolShown(shown: boolean): void;
  /** Any user input: pointer, touch, key (incl. foot-pedal keys). Restarts the timeout. */
  userInput(): void;
  /** From `core.wakeLock.timeoutMinutes`. */
  setTimeoutMinutes(minutes: number): void;
  /** From the cascade availability setting (T14). */
  setEnabled(enabled: boolean): void;
  dispose(): void;
}

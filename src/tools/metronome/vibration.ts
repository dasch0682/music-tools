import type { Click } from './clock';

/** Vibration length per beat, milliseconds: longer on the loud beat (T19, silent mode). */
export const VIBRATE_MS = { loud: 60, beat: 30 } as const;

/**
 * How long to vibrate for a click (0 = not at all): only on the beats that sound, not on
 * subdivisions, so the pulses stay apart.
 */
export function vibrationFor(click: Pick<Click, 'accent' | 'sub'>): number {
  if (click.sub > 0 || click.accent === 'off') return 0;
  return click.accent === 'loud' ? VIBRATE_MS.loud : VIBRATE_MS.beat;
}

type Vibrating = { vibrate?: (pattern: number) => boolean };

/**
 * Whether this browser offers the Vibration API (feature detection only: which browsers and
 * devices really vibrate is not verified).
 */
export const canVibrate = (nav: unknown = globalThis.navigator): boolean =>
  typeof (nav as Vibrating | undefined)?.vibrate === 'function';

/** Vibrate for `ms` if the browser can; failures are ignored. */
export function vibrate(ms: number, nav: unknown = globalThis.navigator): void {
  if (ms <= 0 || !canVibrate(nav)) return;
  try {
    (nav as Required<Vibrating>).vibrate(ms);
  } catch {
    // Refused (e.g. no user activation yet): the visual beat still shows.
  }
}

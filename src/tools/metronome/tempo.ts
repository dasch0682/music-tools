/**
 * Tempo of the Metronome (T18): beats per minute of the meter's beat unit (in 7/8 the eighth
 * note gets the beat). Tap tempo turns taps into a tempo.
 */
export const MIN_TEMPO = 20;
export const MAX_TEMPO = 300;
export const DEFAULT_TEMPO = 120;

export function clampTempo(bpm: number): number {
  if (!Number.isFinite(bpm)) return DEFAULT_TEMPO;
  return Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(bpm)));
}

/** Seconds between two beats. */
export const beatSeconds = (bpm: number): number => 60 / clampTempo(bpm);

/** A pause longer than this (ms) starts a new series of taps. */
export const TAP_RESET_MS = 2000;
/** Intervals averaged for the tapped tempo (the most recent ones). */
export const TAP_INTERVALS = 4;

export interface TapTempo {
  /** Record a tap at `timeMs` (e.g. `performance.now()`); returns the tempo, or null after one tap. */
  tap(timeMs: number): number | null;
  reset(): void;
}

/**
 * Tap tempo: the average of the last few intervals between taps, rounded and clamped to the
 * tempo range. A long pause (or a tap earlier than the previous one) starts over.
 */
export function createTapTempo(): TapTempo {
  let taps: number[] = [];
  return {
    tap(timeMs) {
      const last = taps[taps.length - 1];
      if (last !== undefined && (timeMs - last > TAP_RESET_MS || timeMs <= last)) taps = [];
      taps.push(timeMs);
      if (taps.length > TAP_INTERVALS + 1) taps = taps.slice(-(TAP_INTERVALS + 1));
      if (taps.length < 2) return null;
      const span = timeMs - (taps[0] ?? timeMs);
      return clampTempo(60000 / (span / (taps.length - 1)));
    },
    reset() {
      taps = [];
    },
  };
}

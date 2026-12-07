import { detectPitch, levelDb, type PitchOptions } from './pitch';

/**
 * Turns a stream of sample blocks into a steady reading for the display (T15): the noise gate
 * (sensitivity), a median over the last few pitches (drops single octave slips and attack
 * transients) and a short hold so the needle does not jump to rest between two notes.
 */
export interface TrackerOptions extends PitchOptions {
  /** Blocks quieter than this (dBFS RMS) are ignored. */
  thresholdDb: number;
  /** How many recent pitches the median uses. Default 5. */
  medianOf?: number;
  /** Keep the last pitch this long (ms) after the sound stops or gets unclear. Default 400. */
  holdMs?: number;
}

export interface TrackerState {
  /** Smoothed pitch in Hz, or null when nothing is heard. */
  frequency: number | null;
  /** Level of the last block, dBFS (−Infinity for silence). */
  levelDb: number;
  /** The last block was louder than the threshold. */
  aboveThreshold: boolean;
}

export const DEFAULT_MEDIAN_OF = 5;
export const DEFAULT_HOLD_MS = 400;

/** Cents between two frequencies, as a magnitude. */
const distanceCents = (a: number, b: number) => Math.abs(1200 * Math.log2(a / b));

export interface PitchTracker {
  /** Analyse one block taken at `timeMs` (any monotonic clock). */
  push(samples: ArrayLike<number>, sampleRate: number, timeMs: number): TrackerState;
  /** Change the noise gate (sensitivity setting) without losing the current reading. */
  setThreshold(db: number): void;
  reset(): void;
}

export function createPitchTracker(options: TrackerOptions): PitchTracker {
  let threshold = options.thresholdDb;
  const size = Math.max(1, options.medianOf ?? DEFAULT_MEDIAN_OF);
  const holdMs = options.holdMs ?? DEFAULT_HOLD_MS;
  let recent: number[] = [];
  let lastHeard = -Infinity;
  let shown: number | null = null;

  const median = (values: number[]) => {
    const s = [...values].sort((a, b) => a - b);
    const mid = s.length >> 1;
    return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
  };

  return {
    push(samples, sampleRate, timeMs) {
      const level = levelDb(samples);
      const above = level >= threshold;
      const result = above ? detectPitch(samples, sampleRate, options) : null;
      if (result) {
        // A new note (more than a semitone away from the running median) starts a new window.
        const current = recent.length ? median(recent) : undefined;
        if (current !== undefined && distanceCents(result.frequency, current) > 100) {
          // Only switch after two blocks agree, so one stray block does not move the needle.
          const last = recent[recent.length - 1] as number;
          recent = distanceCents(result.frequency, last) <= 100 ? [last] : [];
        }
        recent.push(result.frequency);
        if (recent.length > size) recent.shift();
        lastHeard = timeMs;
        if (shown === null || recent.length >= 2) shown = median(recent);
      } else if (timeMs - lastHeard > holdMs) {
        recent = [];
        shown = null;
      }
      return { frequency: shown, levelDb: level, aboveThreshold: above };
    },
    setThreshold(db) {
      threshold = db;
    },
    reset() {
      recent = [];
      lastHeard = -Infinity;
      shown = null;
    },
  };
}

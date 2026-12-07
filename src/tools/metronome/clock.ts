import { accentsFor, clampBeats, defaultAccent, type Accent } from './meter';
import { beatSeconds } from './tempo';

/** One click to schedule. */
export interface Click {
  /** Audio-clock time, seconds. */
  time: number;
  /** Beat within its bar, from 0. */
  beat: number;
  /** Bar number from 0 (count-in bars are not counted). */
  bar: number;
  accent: Accent;
  /** Part of the count-in before the music starts. */
  countIn: boolean;
}

export interface ClockPlan {
  tempo: number;
  beats: number;
  accents: readonly Accent[];
  /** Count-in bars before bar 0 (0 = none). */
  countInBars: number;
}

/**
 * Beat clock (pure, no audio): the times of all clicks from `start`. Every time is computed as
 * `anchor + k * period` (never by adding up periods), so it does not drift. A tempo change
 * re-anchors at the next beat not yet handed out; a meter change starts a new bar there.
 * Count-in clicks use a fixed pattern (first beat loud, the others normal) so they are heard
 * whatever the accents are.
 */
export function createBeatClock(start: number, plan: ClockPlan) {
  let period = beatSeconds(plan.tempo);
  let beats = clampBeats(plan.beats);
  let accents = accentsFor(plan.accents, beats);
  let anchorTime = start;
  let anchorIndex = 0;
  /** Next beat index (from 0) not yet handed out. */
  let next = 0;
  /** Index of the first beat after the count-in, and of the current bar structure's start. */
  let countInEnd = Math.max(0, Math.round(plan.countInBars)) * beats;
  let barStart = countInEnd;
  let barOffset = 0;

  const timeOf = (n: number) => anchorTime + (n - anchorIndex) * period;

  return {
    /** Time of the next click not yet handed out. */
    get nextTime() {
      return timeOf(next);
    },
    /** Every click with time `< until`, each handed out once. */
    clicks(until: number): Click[] {
      const out: Click[] = [];
      for (let t = timeOf(next); t < until; t = timeOf(++next)) {
        if (next < countInEnd) {
          const beat = next % beats;
          out.push({ time: t, beat, bar: -1, accent: defaultAccent(beat), countIn: true });
        } else {
          const k = next - barStart;
          const beat = k % beats;
          out.push({
            time: t,
            beat,
            bar: barOffset + Math.floor(k / beats),
            accent: accents[beat] ?? defaultAccent(beat),
            countIn: false,
          });
        }
      }
      return out;
    },
    setTempo(tempo: number) {
      anchorTime = timeOf(next);
      anchorIndex = next;
      period = beatSeconds(tempo);
    },
    /** New beat count: the next beat starts a new bar (a running count-in ends). */
    setMeter(count: number, stored: readonly Accent[]) {
      const b = clampBeats(count);
      accents = accentsFor(stored, b);
      if (b === beats) return;
      if (next < countInEnd) countInEnd = next;
      if (next > barStart) barOffset += Math.ceil((next - barStart) / beats);
      barStart = Math.max(next, countInEnd);
      beats = b;
    },
    setAccents(stored: readonly Accent[]) {
      accents = accentsFor(stored, beats);
    },
  };
}

export type BeatClock = ReturnType<typeof createBeatClock>;

import { accentsFor, clampBeats, defaultAccent, type Accent } from './meter';
import { MIN_SWING, subdivisionOffsets, type Subdivision } from './subdivision';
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
  /** Subdivision click within its beat, from 0 (0 = the beat itself; T19). */
  sub: number;
}

export interface ClockPlan {
  tempo: number;
  beats: number;
  accents: readonly Accent[];
  /** Count-in bars before bar 0 (0 = none). */
  countInBars: number;
  /** Clicks between the beats (T19; default none). The count-in has none. */
  subdivision?: Subdivision;
  /** Swing percent, 50 = straight (T19). */
  swing?: number;
}

/**
 * Beat clock (pure, no audio): the times of all clicks from `start`. Every beat time is computed
 * as `anchor + k * period` (never by adding up periods), so it does not drift; subdivision
 * clicks sit at fixed fractions of their beat (`subdivisionOffsets`). A tempo change re-anchors
 * at the next beat not yet started; a meter or subdivision change applies from there too (a
 * meter change starts a new bar). Count-in clicks use a fixed pattern (first beat loud, the
 * others normal, no subdivisions) so they are heard whatever the accents are.
 */
export function createBeatClock(start: number, plan: ClockPlan) {
  let period = beatSeconds(plan.tempo);
  let beats = clampBeats(plan.beats);
  let accents = accentsFor(plan.accents, beats);
  let offsets = subdivisionOffsets(plan.subdivision ?? 'none', plan.swing ?? MIN_SWING);
  let anchorTime = start;
  let anchorIndex = 0;
  /** Next beat index (from 0) not yet started, or the one in progress when `subNext > 0`. */
  let next = 0;
  /** Next subdivision click of beat `next` (0 = the beat itself not handed out yet). */
  let subNext = 0;
  /** Time, length and offsets of the beat in progress (fixed once its first click is out). */
  let current = { time: start, length: period, offsets: [0] };
  /** Index of the first beat after the count-in, and of the current bar structure's start. */
  let countInEnd = Math.max(0, Math.round(plan.countInBars)) * beats;
  let barStart = countInEnd;
  let barOffset = 0;

  const timeOf = (n: number) => anchorTime + (n - anchorIndex) * period;
  /** First beat not started yet. */
  const upcoming = () => (subNext > 0 ? next + 1 : next);
  const nextClickTime = () =>
    subNext > 0
      ? current.time + (current.offsets[subNext] ?? 0) * current.length
      : timeOf(next);

  return {
    /** Time of the next click not yet handed out. */
    get nextTime() {
      return nextClickTime();
    },
    /** Every click with time `< until`, each handed out once. */
    clicks(until: number): Click[] {
      const out: Click[] = [];
      for (let t = nextClickTime(); t < until; t = nextClickTime()) {
        const countIn = next < countInEnd;
        if (subNext === 0) {
          current = { time: t, length: period, offsets: countIn ? [0] : offsets };
        }
        if (countIn) {
          const beat = next % beats;
          out.push({ time: t, beat, bar: -1, accent: defaultAccent(beat), countIn, sub: 0 });
        } else {
          const k = next - barStart;
          const beat = k % beats;
          out.push({
            time: t,
            beat,
            bar: barOffset + Math.floor(k / beats),
            accent: accents[beat] ?? defaultAccent(beat),
            countIn,
            sub: subNext,
          });
        }
        if (++subNext >= current.offsets.length) {
          subNext = 0;
          next++;
        }
      }
      return out;
    },
    setTempo(tempo: number) {
      const n = upcoming();
      anchorTime = timeOf(n);
      anchorIndex = n;
      period = beatSeconds(tempo);
    },
    /** New beat count: the next beat starts a new bar (a running count-in ends). */
    setMeter(count: number, stored: readonly Accent[]) {
      const b = clampBeats(count);
      accents = accentsFor(stored, b);
      if (b === beats) return;
      const n = upcoming();
      if (n < countInEnd) countInEnd = n;
      if (n > barStart) barOffset += Math.ceil((n - barStart) / beats);
      barStart = Math.max(n, countInEnd);
      beats = b;
    },
    setAccents(stored: readonly Accent[]) {
      accents = accentsFor(stored, beats);
    },
    /** New subdivision or swing, from the next beat. */
    setSubdivision(sub: Subdivision, swing: number = MIN_SWING) {
      offsets = subdivisionOffsets(sub, swing);
    },
  };
}

export type BeatClock = ReturnType<typeof createBeatClock>;

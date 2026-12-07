import { describe, expect, it } from 'vitest';
import { createPitchTracker } from './tracker';
import { BLOCK, RATE, STRING, cents, must, tone } from './signals.test-helpers';

const quiet = (f: number) => tone(f, { amplitude: 0.002 }); // about −57 dBFS
const loud = (f: number, offset = 0) => tone(f, { harmonics: STRING, amplitude: 0.5, offset });

describe('pitch tracker: noise threshold, smoothing and hold', () => {
  it('ignores blocks below the noise threshold and measures them once the gate is lowered', () => {
    const tracker = createPitchTracker({ thresholdDb: -40 });
    const s = tracker.push(quiet(440), RATE, 0);
    expect(s.aboveThreshold).toBe(false);
    expect(s.frequency).toBeNull();
    expect(s.levelDb).toBeLessThan(-50);
    tracker.setThreshold(-70);
    const t = tracker.push(quiet(440), RATE, 20);
    expect(t.aboveThreshold).toBe(true);
    expect(Math.abs(cents(must(t.frequency), 440))).toBeLessThan(1);
  });

  it('keeps the note through one stray block (e.g. an octave slip) and follows a real change', () => {
    const tracker = createPitchTracker({ thresholdDb: -60 });
    for (let i = 0; i < 4; i++) tracker.push(loud(196, i * BLOCK), RATE, i * 16);
    const stray = tracker.push(loud(392), RATE, 64);
    expect(Math.abs(cents(must(stray.frequency), 196))).toBeLessThan(1);
    tracker.push(loud(196), RATE, 80);
    // A new note is shown once two blocks agree.
    tracker.push(loud(293.66), RATE, 96);
    const changed = tracker.push(loud(293.66, BLOCK), RATE, 112);
    expect(Math.abs(cents(must(changed.frequency), 293.66))).toBeLessThan(1);
  });

  it('holds the last pitch briefly after the sound stops, then rests', () => {
    const tracker = createPitchTracker({ thresholdDb: -60, holdMs: 300 });
    tracker.push(loud(440), RATE, 0);
    const silent = new Float32Array(BLOCK);
    expect(tracker.push(silent, RATE, 200).frequency).not.toBeNull();
    expect(tracker.push(silent, RATE, 400).frequency).toBeNull();
  });

  it('reset clears the reading', () => {
    const tracker = createPitchTracker({ thresholdDb: -60 });
    tracker.push(loud(440), RATE, 0);
    tracker.reset();
    expect(tracker.push(new Float32Array(BLOCK), RATE, 1).frequency).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import {
  MAX_TEMPO,
  MIN_TEMPO,
  TAP_RESET_MS,
  beatSeconds,
  clampTempo,
  createTapTempo,
} from './tempo';

describe('tempo', () => {
  it('clamps and rounds the tempo; beat length follows it', () => {
    expect(clampTempo(5)).toBe(MIN_TEMPO);
    expect(clampTempo(1000)).toBe(MAX_TEMPO);
    expect(clampTempo(99.6)).toBe(100);
    expect(beatSeconds(120)).toBe(0.5);
    expect(beatSeconds(60)).toBe(1);
  });
});

describe('tap tempo', () => {
  it('needs two taps, then averages the intervals', () => {
    const tap = createTapTempo();
    expect(tap.tap(1000)).toBeNull();
    expect(tap.tap(1500)).toBe(120);
    expect(tap.tap(2000)).toBe(120);
    // Uneven taps: average of the intervals (500, 500, 700 → 566.7 ms ≈ 106 BPM).
    expect(tap.tap(2700)).toBe(106);
  });

  it('uses only the last four intervals', () => {
    const tap = createTapTempo();
    [0, 1000, 2000].forEach((t) => tap.tap(t)); // 60 BPM
    let bpm: number | null = null;
    for (let t = 2500; t <= 4500; t += 500) bpm = tap.tap(t); // then 120 BPM
    expect(bpm).toBe(120);
  });

  it('starts over after a long pause', () => {
    const tap = createTapTempo();
    tap.tap(0);
    tap.tap(1000);
    expect(tap.tap(1000 + TAP_RESET_MS + 1)).toBeNull();
    expect(tap.tap(1000 + TAP_RESET_MS + 1 + 250)).toBe(240);
  });

  it('clamps tapped tempos to the range', () => {
    const tap = createTapTempo();
    tap.tap(0);
    expect(tap.tap(50)).toBe(MAX_TEMPO);
  });
});

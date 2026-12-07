import { describe, expect, it } from 'vitest';
import {
  MIN_LOOP_SECONDS,
  SPEED_MAX,
  SPEED_MIN,
  clampSpeed,
  clampTime,
  formatTime,
  loopJump,
  loopRange,
  ratioAtTime,
  startTime,
  timeAtRatio,
} from './loop';

describe('seek maths (waveform with seek)', () => {
  it('maps a position on the waveform to a time and back', () => {
    expect(timeAtRatio(0.25, 120)).toBe(30);
    expect(ratioAtTime(30, 120)).toBe(0.25);
  });
  it('clamps to the media', () => {
    expect(timeAtRatio(-1, 10)).toBe(0);
    expect(timeAtRatio(2, 10)).toBe(10);
    expect(clampTime(Number.NaN, 10)).toBe(0);
    expect(clampTime(5, Number.POSITIVE_INFINITY)).toBe(0);
    expect(ratioAtTime(5, 0)).toBe(0);
  });
  it('formats times as m:ss', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65.9)).toBe('1:05');
    expect(formatTime(Number.NaN)).toBe('0:00');
    expect(formatTime(65.37, true)).toBe('1:05.3');
    expect(formatTime(0, true)).toBe('0:00.0');
  });
});

describe('A–B loop', () => {
  it('needs both points, in any order, at least the minimum apart', () => {
    expect(loopRange(undefined, 3, 10)).toBeUndefined();
    expect(loopRange(4, 2, 10)).toEqual({ a: 2, b: 4 });
    expect(loopRange(2, 2 + MIN_LOOP_SECONDS / 2, 10)).toBeUndefined();
    expect(loopRange(8, 20, 10)).toEqual({ a: 8, b: 10 });
  });
  it('jumps back to A once playback reaches B', () => {
    const loop = { a: 2, b: 4 };
    expect(loopJump(3.9, loop)).toBeUndefined();
    expect(loopJump(4, loop)).toBe(2);
    expect(loopJump(4.02, loop)).toBe(2);
    expect(loopJump(1, loop)).toBeUndefined();
    expect(loopJump(5, undefined)).toBeUndefined();
  });
  it('starts at A when the position is outside the loop', () => {
    const loop = { a: 2, b: 4 };
    expect(startTime(3, loop)).toBe(3);
    expect(startTime(1, loop)).toBe(2);
    expect(startTime(4, loop)).toBe(2);
    expect(startTime(7, undefined)).toBe(7);
  });
});

describe('speed', () => {
  it('stays in range, on the step', () => {
    expect(clampSpeed(0.01)).toBe(SPEED_MIN);
    expect(clampSpeed(9)).toBe(SPEED_MAX);
    expect(clampSpeed(0.77)).toBe(0.75);
    expect(clampSpeed(Number.NaN)).toBe(1);
  });
});

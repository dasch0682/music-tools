import { describe, expect, it } from 'vitest';
import { MAX_SWING, MIN_SWING, clampSwing, subdivisionOffsets, swings } from './subdivision';

describe('subdivisions', () => {
  it('splits a beat into 1, 2, 3 or 4 even parts', () => {
    expect(subdivisionOffsets('none')).toEqual([0]);
    expect(subdivisionOffsets('eighths')).toEqual([0, 0.5]);
    expect(subdivisionOffsets('triplets')).toEqual([0, 1 / 3, 2 / 3]);
    expect(subdivisionOffsets('sixteenths')).toEqual([0, 0.25, 0.5, 0.75]);
  });

  it('swing moves the second note of each pair; triplets and none do not swing', () => {
    expect(subdivisionOffsets('eighths', 75)).toEqual([0, 0.75]);
    expect(subdivisionOffsets('sixteenths', 60)).toEqual([0, 0.3, 0.5, 0.8]);
    expect(subdivisionOffsets('triplets', 75)).toEqual([0, 1 / 3, 2 / 3]);
    expect([swings('eighths'), swings('sixteenths'), swings('triplets'), swings('none')]).toEqual(
      [true, true, false, false],
    );
  });

  it('keeps swing between straight and 3:1', () => {
    expect(clampSwing(10)).toBe(MIN_SWING);
    expect(clampSwing(99)).toBe(MAX_SWING);
    expect(clampSwing(Number.NaN)).toBe(MIN_SWING);
    expect(subdivisionOffsets('eighths', 99)).toEqual([0, 0.75]);
  });
});

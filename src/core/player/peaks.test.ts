import { describe, expect, it } from 'vitest';
import { computePeaks } from './peaks';

describe('computePeaks (waveform)', () => {
  it('gives min and max per column over all channels', () => {
    const left = new Float32Array([0, 0.5, -0.25, 0, 0.1, 0.2, -0.9, 0]);
    const right = new Float32Array([0, 0.6, 0, 0, 0, 0, 0, 0.3]);
    expect(computePeaks([left, right], 2)).toEqual([
      { min: -0.25, max: expect.closeTo(0.6, 5) },
      { min: expect.closeTo(-0.9, 5), max: expect.closeTo(0.3, 5) },
    ]);
  });
  it('clamps to −1…1 and fills columns past the end with silence', () => {
    const peaks = computePeaks([new Float32Array([2, -3])], 4);
    expect(peaks).toHaveLength(4);
    expect(peaks[0]).toEqual({ min: 1, max: 1 });
    expect(peaks.some((p) => p.min === -1)).toBe(true);
    expect(computePeaks([], 3)).toEqual([
      { min: 0, max: 0 },
      { min: 0, max: 0 },
      { min: 0, max: 0 },
    ]);
  });
});

import { describe, expect, it } from 'vitest';
import { MB } from '../../core/storage';
import {
  SAFETY_SLICES,
  minStartBytes,
  minutesFor,
  recordingCap,
  shouldAutoStop,
  sliceBytes,
} from './limits';

describe('recording size limits (SPEC §13 D12, D14)', () => {
  it('a slice of one second at 128 kbps is 16 000 bytes', () => {
    expect(sliceBytes(128_000)).toBe(16_000);
    expect(sliceBytes(128_000, 500)).toBe(8_000);
    expect(minStartBytes(128_000)).toBe(SAFETY_SLICES * 16_000);
  });

  it('the cap is the per-file limit, or the room left when that is smaller', () => {
    expect(recordingCap(5 * MB, 100 * MB)).toEqual({ bytes: 5 * MB, reason: 'file' });
    expect(recordingCap(5 * MB, 2 * MB)).toEqual({ bytes: 2 * MB, reason: 'space' });
    expect(recordingCap(5 * MB, -1)).toEqual({ bytes: 0, reason: 'space' });
  });

  it('stops before the next slices could pass the cap', () => {
    const cap = 5 * MB;
    expect(shouldAutoStop(cap - 40_000, cap, 128_000)).toBe(false);
    expect(shouldAutoStop(cap - 32_000, cap, 128_000)).toBe(false);
    expect(shouldAutoStop(cap - 31_999, cap, 128_000)).toBe(true);
    expect(shouldAutoStop(cap + 1, cap, 128_000)).toBe(true);
  });

  it('5 MB is about 5 minutes at 128 kbps (arithmetic only)', () => {
    expect(minutesFor(5 * MB, 128_000)).toBe(5);
    expect(minutesFor(5 * MB, 0)).toBe(0);
  });
});

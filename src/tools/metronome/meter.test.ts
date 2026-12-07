import { describe, expect, it } from 'vitest';
import { ACCENTS, accentsFor, clampBeats, defaultAccent, nextAccent } from './meter';

describe('meter and accents', () => {
  it('defaults to first beat loud, others normal', () => {
    expect(accentsFor([], 4)).toEqual(['loud', 'normal', 'normal', 'normal']);
    expect(defaultAccent(0)).toBe('loud');
    expect(defaultAccent(3)).toBe('normal');
  });

  it('keeps stored accents by position and fills missing or invalid ones', () => {
    expect(accentsFor(['loud', 'off', 'bad', 'soft'], 7)).toEqual([
      'loud',
      'off',
      'normal',
      'soft',
      'normal',
      'normal',
      'normal',
    ]);
    expect(accentsFor(['soft', 'loud', 'off'], 2)).toEqual(['soft', 'loud']);
    expect(accentsFor('nonsense', 3)).toEqual(['loud', 'normal', 'normal']);
  });

  it('supports odd meters up to 16 beats and clamps the count', () => {
    expect(accentsFor([], 7)).toHaveLength(7);
    expect(accentsFor([], 11)).toHaveLength(11);
    expect(clampBeats(0)).toBe(1);
    expect(clampBeats(40)).toBe(16);
    expect(clampBeats(Number.NaN)).toBe(4);
  });

  it('cycles loud → normal → soft → off → loud', () => {
    expect(ACCENTS.map(nextAccent)).toEqual(['normal', 'soft', 'off', 'loud']);
  });
});

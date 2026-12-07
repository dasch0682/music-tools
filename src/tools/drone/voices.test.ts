import { describe, expect, it } from 'vitest';
import { DRONE_SOUNDS, VOICES, isDroneSound, periodicCoefficients } from './voices';

describe('drone voices', () => {
  it('offers sine, organ, strings and reed', () => {
    expect(DRONE_SOUNDS).toEqual(['sine', 'organ', 'strings', 'reed']);
    expect(isDroneSound('reed')).toBe(true);
    expect(isDroneSound('flute')).toBe(false);
  });

  it('keeps the fundamental the strongest partial of every custom wave', () => {
    for (const sound of DRONE_SOUNDS) {
      const partials = VOICES[sound].partials;
      if (!partials) continue;
      const [first = 0, ...rest] = partials;
      expect(first).toBe(1);
      rest.forEach((a) => expect(a).toBeLessThan(first));
    }
  });

  it('filters above the fundamental, so the drone pitch is kept', () => {
    for (const sound of DRONE_SOUNDS) {
      const lowpass = VOICES[sound].lowpass;
      if (lowpass) expect(lowpass.harmonic).toBeGreaterThan(1);
    }
  });

  it('builds periodic wave coefficients with a zero DC term', () => {
    const { real, imag } = periodicCoefficients([1, 0.5]);
    expect(Array.from(real)).toEqual([0, 0, 0]);
    expect(Array.from(imag)).toEqual([0, 1, 0.5]);
  });
});

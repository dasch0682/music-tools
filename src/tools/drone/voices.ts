/**
 * Drone sound types (T20, SPEC §9): how each one is built from Web Audio nodes. Pure data, no
 * audio here. Every voice has its fundamental at the target frequency, so the drone stays a
 * reference pitch whatever the sound.
 */
export const DRONE_SOUNDS = ['sine', 'organ', 'strings', 'reed'] as const;
export type DroneSound = (typeof DRONE_SOUNDS)[number];

export const isDroneSound = (v: unknown): v is DroneSound =>
  DRONE_SOUNDS.includes(v as DroneSound);

export interface Voice {
  /** Built-in oscillator waveform, or `custom` with `partials`. */
  wave: OscillatorType;
  /**
   * Harmonic amplitudes for a custom wave (index 0 = fundamental, 1 = 2nd harmonic, …), used
   * with `createPeriodicWave` (sine terms).
   */
  partials?: readonly number[];
  /** Optional low-pass filter, its cut-off as a multiple of the drone frequency. */
  lowpass?: { harmonic: number; q: number };
  /**
   * Level of this voice before the volume. Rough balance so that switching sound does not jump
   * in loudness; set by ear, not measured.
   */
  level: number;
}

/**
 * Synthesised approximations, not recordings:
 * - sine: pure tone.
 * - organ: several harmonics added (like organ stops at 8′, 4′, 2⅔′, 2′).
 * - strings: bright sawtooth, softened by a low-pass filter.
 * - reed: mostly odd harmonics (hollow, clarinet-like), softened by a low-pass filter.
 */
export const VOICES: Record<DroneSound, Voice> = {
  sine: { wave: 'sine', level: 1 },
  organ: { wave: 'custom', partials: [1, 0.7, 0.45, 0.5, 0, 0.25, 0, 0.2], level: 0.6 },
  strings: { wave: 'sawtooth', lowpass: { harmonic: 6, q: 0.7 }, level: 0.6 },
  reed: {
    wave: 'custom',
    partials: [1, 0.08, 0.6, 0.06, 0.4, 0.04, 0.25, 0.03, 0.15],
    lowpass: { harmonic: 10, q: 0.7 },
    level: 0.7,
  },
};

/** Real and imaginary coefficient arrays for `createPeriodicWave` (index 0 is the DC term). */
export function periodicCoefficients(partials: readonly number[]): {
  real: Float32Array;
  imag: Float32Array;
} {
  const real = new Float32Array(partials.length + 1);
  const imag = new Float32Array(partials.length + 1);
  partials.forEach((a, i) => (imag[i + 1] = a));
  return { real, imag };
}

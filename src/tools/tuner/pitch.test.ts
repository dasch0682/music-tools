import { describe, expect, it } from 'vitest';
import { detectPitch, levelDb, nsdf, rms } from './pitch';
import {
  BLOCK,
  CLARINET,
  FLUTE,
  RATE,
  STRING,
  VOICE,
  cents,
  must,
  noise,
  tone,
} from './signals.test-helpers';

describe('detectPitch (McLeod pitch method)', () => {
  it('measures pure tones across the range within 0.5 cent', () => {
    for (const f of [41.2, 55, 82.41, 110, 196, 261.63, 440, 659.25, 1046.5, 2093, 3520]) {
      const r = detectPitch(tone(f), RATE);
      expect(r, `${f} Hz`).not.toBeNull();
      expect(Math.abs(cents(must(r).frequency, f)), `${f} Hz`).toBeLessThan(0.5);
      expect(must(r).clarity).toBeGreaterThan(0.95);
    }
  });

  it('is robust for string, reed (wind), flute and voice-like spectra: right octave, within 1 cent', () => {
    const cases: [string, readonly number[], number[]][] = [
      ['string', STRING, [98, 196, 293.66, 440, 659.25]],
      ['clarinet', CLARINET, [146.83, 233.08, 392, 587.33]],
      ['flute', FLUTE, [261.63, 523.25, 1046.5, 2093]],
      ['voice', VOICE, [98, 130.81, 220, 330]],
    ];
    for (const [name, harmonics, freqs] of cases) {
      for (const f of freqs) {
        const r = detectPitch(tone(f, { harmonics }), RATE);
        expect(r, `${name} ${f}`).not.toBeNull();
        expect(Math.abs(cents(must(r).frequency, f)), `${name} ${f}`).toBeLessThan(1);
      }
    }
  });

  it('stays within 3 cents with background noise (SNR about 20 dB)', () => {
    for (const [harmonics, f] of [
      [STRING, 196],
      [CLARINET, 233.08],
      [VOICE, 220],
      [FLUTE, 880],
    ] as const) {
      const r = detectPitch(tone(f, { harmonics, noise: 0.05, seed: 3 }), RATE);
      expect(r, `${f}`).not.toBeNull();
      expect(Math.abs(cents(must(r).frequency, f)), `${f}`).toBeLessThan(3);
    }
  });

  it('follows the centre of a vibrato (singers, strings) within the vibrato depth', () => {
    const r = detectPitch(
      tone(440, { harmonics: VOICE, vibratoCents: 20, vibratoHz: 5.5 }),
      RATE,
    );
    expect(r).not.toBeNull();
    expect(Math.abs(cents(must(r).frequency, 440))).toBeLessThanOrEqual(20);
  });

  it('works at 44.1 kHz too', () => {
    const r = detectPitch(tone(329.63, { harmonics: STRING, rate: 44100 }), 44100);
    expect(Math.abs(cents(must(r).frequency, 329.63))).toBeLessThan(1);
  });

  it('reports nothing for silence, white noise or out-of-range input', () => {
    expect(detectPitch(new Float32Array(BLOCK), RATE)).toBeNull();
    const rnd = noise(11);
    const white = Float32Array.from({ length: BLOCK }, () => 0.3 * rnd());
    expect(detectPitch(white, RATE)).toBeNull();
    expect(detectPitch(tone(8000), RATE)).toBeNull();
    expect(detectPitch(tone(440).slice(0, 3), RATE)).toBeNull();
    expect(detectPitch(tone(440), 0)).toBeNull();
  });

  it('respects a custom frequency range', () => {
    expect(detectPitch(tone(80), RATE, { minFrequency: 100 })).toBeNull();
    expect(detectPitch(tone(1000), RATE, { maxFrequency: 500 })).toBeNull();
  });
});

describe('nsdf and levels', () => {
  it('nsdf is 1 at lag 0 and close to 1 at the period', () => {
    const n = nsdf(tone(480), 200); // period = 100 samples
    expect(n[0]).toBeCloseTo(1, 6);
    expect((n[100] ?? 0)).toBeGreaterThan(0.97);
    expect((n[50] ?? 0)).toBeLessThan(-0.9);
  });

  it('rms and levelDb ignore DC and measure a sine', () => {
    const s = tone(440, { amplitude: 1 }).map((v) => v + 0.3);
    expect(rms(s)).toBeCloseTo(Math.SQRT1_2, 2);
    expect(levelDb(tone(440, { amplitude: 1 }))).toBeCloseTo(-3.01, 1);
    expect(levelDb(new Float32Array(16))).toBe(-Infinity);
    expect(rms([])).toBe(0);
  });
});

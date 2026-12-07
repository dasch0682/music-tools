import { describe, expect, it } from 'vitest';
import { IN_TUNE_CENTS, readingFor } from './reading';

const base = { a4: 440, transposition: 'concert', language: 'en', naming: 'auto' } as const;

describe('tuner reading: note name, cents, A4 and transposition', () => {
  it('names the nearest note with octave and the offset in cents', () => {
    const r = readingFor(440, base);
    expect(r).toMatchObject({ name: 'A', octave: 4, concertMidi: 69, writtenMidi: 69, inTune: true });
    expect(r.cents).toBeCloseTo(0, 6);
    const sharp = readingFor(440 * 2 ** (20 / 1200), base);
    expect(sharp.cents).toBeCloseTo(20, 6);
    expect(sharp.inTune).toBe(false);
    expect(readingFor(261.63, base)).toMatchObject({ name: 'C', octave: 4 });
  });

  it('uses the A4 reference: 440 Hz is sharp against A4 = 415 … and in tune against 440', () => {
    const r = readingFor(415, { ...base, a4: 415 });
    expect(r.name).toBe('A');
    expect(r.cents).toBeCloseTo(0, 6);
    const against442 = readingFor(440, { ...base, a4: 442 });
    expect(against442.name).toBe('A');
    expect(against442.cents).toBeCloseTo(1200 * Math.log2(440 / 442), 6);
  });

  it('shows the written note for transposing instruments, same cents', () => {
    // Concert B♭3 (233.08 Hz) is written C4 for a B♭ instrument.
    const bb = readingFor(233.08, { ...base, transposition: 'Bb' });
    expect(bb).toMatchObject({ name: 'C', octave: 4, concertMidi: 58, writtenMidi: 60 });
    expect(bb.cents).toBeCloseTo(readingFor(233.08, base).cents, 9);
    // Concert E♭4 is written C5 for an E♭ instrument; concert F4 is written C5 for an F instrument.
    expect(readingFor(311.13, { ...base, transposition: 'Eb' })).toMatchObject({ name: 'C', octave: 5 });
    expect(readingFor(349.23, { ...base, transposition: 'F' })).toMatchObject({ name: 'C', octave: 5 });
  });

  it('follows language and naming override', () => {
    expect(readingFor(293.66, { ...base, language: 'fr' }).name).toBe('Ré');
    expect(readingFor(293.66, { ...base, language: 'es' }).name).toBe('Re');
    expect(readingFor(293.66, { ...base, language: 'fr', naming: 'letters' }).name).toBe('D');
    expect(readingFor(277.18, base).name).toBe('C♯');
  });

  it('in tune means within ±IN_TUNE_CENTS', () => {
    expect(readingFor(440 * 2 ** (IN_TUNE_CENTS / 1200 - 1e-6), base).inTune).toBe(true);
    expect(readingFor(440 * 2 ** ((IN_TUNE_CENTS + 0.5) / 1200), base).inTune).toBe(false);
  });
});

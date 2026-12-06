import { describe, expect, it } from 'vitest';
import {
  concertToWritten,
  equalTemperament,
  frequencyToMidi,
  getTemperament,
  midiToFrequency,
  nearestNote,
  noteName,
  pitchClassName,
  registerTemperament,
  resolveNaming,
  writtenToConcert,
} from './index';

describe('note <-> frequency', () => {
  it('A4 is 440 by default and C4 is ~261.63', () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(60)).toBeCloseTo(261.6256, 3);
  });
  it('honours the A4 reference', () => {
    expect(midiToFrequency(69, 442)).toBe(442);
    expect(midiToFrequency(81, 415)).toBeCloseTo(830, 9);
    expect(frequencyToMidi(442, 442)).toBeCloseTo(69, 9);
  });
  it('round-trips', () => {
    for (const midi of [21, 40, 60, 69, 100]) {
      expect(frequencyToMidi(midiToFrequency(midi, 435), 435)).toBeCloseTo(midi, 9);
    }
  });
  it('rejects invalid frequencies', () => {
    expect(() => frequencyToMidi(0)).toThrow(RangeError);
    expect(() => frequencyToMidi(NaN)).toThrow(RangeError);
  });
  it('finds the nearest note and cents', () => {
    const n = nearestNote(446);
    expect(n.midi).toBe(69);
    expect(n.cents).toBeCloseTo(23.46, 1);
    expect(nearestNote(430).midi).toBe(69);
    expect(nearestNote(430).cents).toBeLessThan(0);
  });
});

describe('note naming', () => {
  it('follows the language by default', () => {
    expect(noteName(60, { language: 'en' })).toBe('C');
    expect(noteName(62, { language: 'fr' })).toBe('Ré');
    expect(noteName(62, { language: 'es' })).toBe('Re');
    expect(noteName(67, { language: 'es' })).toBe('Sol');
  });
  it('can be overridden', () => {
    expect(noteName(60, { language: 'en', naming: 'solfege' })).toBe('Do');
    expect(noteName(60, { language: 'fr', naming: 'letters' })).toBe('C');
    expect(resolveNaming('fr', 'auto')).toBe('solfege');
    expect(resolveNaming('en')).toBe('letters');
  });
  it('spells sharps and flats', () => {
    expect(pitchClassName(1, { language: 'en' })).toBe('C♯');
    expect(pitchClassName(1, { language: 'en', accidental: 'flat' })).toBe('D♭');
    expect(pitchClassName(10, { language: 'fr', accidental: 'flat' })).toBe('Si♭');
  });
  it('adds octave numbers (C4 = 60) and handles negatives', () => {
    expect(noteName(60, { language: 'en', octave: true })).toBe('C4');
    expect(noteName(69, { language: 'en', octave: true })).toBe('A4');
    expect(noteName(61, { language: 'fr', octave: true })).toBe('Do♯4');
    expect(pitchClassName(-1, { language: 'en' })).toBe('B');
  });
});

describe('transposition', () => {
  it('concert is identity', () => {
    expect(concertToWritten(60, 'concert')).toBe(60);
  });
  it('B♭: concert B♭ is written C', () => {
    expect(concertToWritten(58, 'Bb')).toBe(60);
    expect(writtenToConcert(60, 'Bb')).toBe(58);
  });
  it('E♭: concert E♭ is written C', () => {
    expect(concertToWritten(63, 'Eb')).toBe(72);
    expect(writtenToConcert(72, 'Eb')).toBe(63);
  });
  it('F: concert F is written C', () => {
    expect(concertToWritten(65, 'F')).toBe(72);
    expect(writtenToConcert(72, 'F')).toBe(65);
  });
});

describe('temperament hook', () => {
  it('defaults to equal and falls back for unknown ids', () => {
    expect(getTemperament(undefined)).toBe(equalTemperament);
    expect(getTemperament('nope')).toBe(equalTemperament);
  });
  it('accepts a registered temperament', () => {
    registerTemperament({
      id: 'test-flat',
      frequency: (_m, a4) => a4,
      midiOf: () => 69,
    });
    expect(midiToFrequency(10, 440, getTemperament('test-flat'))).toBe(440);
  });
});

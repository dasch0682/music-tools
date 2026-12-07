import { describe, expect, it } from 'vitest';
import {
  equalTemperament,
  midiToFrequency,
  registerTemperament,
  getTemperament,
  type Temperament,
} from '../../core/music';
import { DRONE_OCTAVES, droneFrequency, droneMidi, writtenMidi } from './pitch';

describe('drone pitch', () => {
  it('maps note and octave to MIDI (C4 = 60, A3 = 57)', () => {
    expect(writtenMidi(0, 4)).toBe(60);
    expect(writtenMidi(9, 3)).toBe(57);
    expect(DRONE_OCTAVES[0]).toBe(1);
  });

  it('uses the A4 reference', () => {
    expect(droneFrequency(9, 4, 'concert', 440, equalTemperament)).toBeCloseTo(440, 6);
    expect(droneFrequency(9, 3, 'concert', 442, equalTemperament)).toBeCloseTo(221, 6);
    expect(droneFrequency(9, 4, 'concert', 415, equalTemperament)).toBeCloseTo(415, 6);
  });

  it('treats the picked note as written for the transposition', () => {
    // Written C4: B♭ instrument sounds B♭3 (58), E♭ sounds E♭3 (51), F sounds F3 (53).
    expect(droneMidi(0, 4, 'Bb')).toBe(58);
    expect(droneMidi(0, 4, 'Eb')).toBe(51);
    expect(droneMidi(0, 4, 'F')).toBe(53);
    expect(droneFrequency(0, 4, 'Bb', 440, equalTemperament)).toBeCloseTo(
      midiToFrequency(58, 440),
      6,
    );
  });

  it('uses the temperament it is given', () => {
    const flat: Temperament = {
      id: 'test-drone-flat',
      frequency: (midi, a4) => equalTemperament.frequency(midi, a4) * 0.5,
      midiOf: (f, a4) => equalTemperament.midiOf(f * 2, a4),
    };
    registerTemperament(flat);
    expect(droneFrequency(9, 4, 'concert', 440, getTemperament('test-drone-flat'))).toBeCloseTo(
      220,
      6,
    );
  });
});

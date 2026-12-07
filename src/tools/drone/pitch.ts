import {
  midiToFrequency,
  writtenToConcert,
  type Temperament,
  type Transposition,
} from '../../core/music';

/** Octaves offered by the picker (scientific pitch notation, C4 = middle C). */
export const DRONE_OCTAVES: readonly number[] = [1, 2, 3, 4, 5, 6];
export const MIN_OCTAVE = 1;
export const MAX_OCTAVE = 6;

/** Written MIDI note of a pitch class (0 = C … 11 = B) and octave. */
export function writtenMidi(pitchClass: number, octave: number): number {
  return (octave + 1) * 12 + pitchClass;
}

/** Sounding (concert) MIDI note of a picked note. */
export function droneMidi(pitchClass: number, octave: number, transposition: Transposition): number {
  return writtenToConcert(writtenMidi(pitchClass, octave), transposition);
}

/**
 * Frequency in Hz of the drone. The picker shows written notes in the current transposition
 * (as the Tuner does), so a B♭ player picking C hears concert B♭; A4 and temperament come from
 * the settings cascade.
 */
export function droneFrequency(
  pitchClass: number,
  octave: number,
  transposition: Transposition,
  a4: number,
  temperament: Temperament,
): number {
  return midiToFrequency(droneMidi(pitchClass, octave, transposition), a4, temperament);
}

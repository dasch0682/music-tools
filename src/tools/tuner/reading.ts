import {
  concertToWritten,
  nearestNote,
  pitchClassName,
  type NoteNamingSetting,
  type Transposition,
} from '../../core/music';
import type { LanguageCode } from '../../core/i18n';

/** What the Tuner shows for a measured frequency (T15). */
export interface TunerReading {
  /** Measured (sounding) frequency, Hz. */
  frequency: number;
  /** Nearest note as sounding (concert), MIDI number. */
  concertMidi: number;
  /** Nearest note as written for the transposing instrument, MIDI number. */
  writtenMidi: number;
  /** Written note name without octave, e.g. `C♯`, `Do♯`. */
  name: string;
  /** Octave of the written note (scientific pitch notation: C4 = middle C). */
  octave: number;
  /** Deviation from the nearest note in cents (−50 … +50, positive = sharp). */
  cents: number;
  inTune: boolean;
}

/** |cents| up to this counts as in tune on the display. */
export const IN_TUNE_CENTS = 5;

export interface ReadingOptions {
  a4: number;
  transposition: Transposition;
  language: LanguageCode;
  naming: NoteNamingSetting;
}

/**
 * Nearest note and offset for a frequency, using the cascade's A4 reference, transposition and
 * note naming. Transposition changes the name shown, never the cents (the offset is the same
 * whether the note is called concert C or written D for a B♭ instrument).
 */
export function readingFor(frequency: number, options: ReadingOptions): TunerReading {
  const { midi, cents } = nearestNote(frequency, options.a4);
  const writtenMidi = concertToWritten(midi, options.transposition);
  return {
    frequency,
    concertMidi: midi,
    writtenMidi,
    name: pitchClassName(writtenMidi, { language: options.language, naming: options.naming }),
    octave: Math.floor(writtenMidi / 12) - 1,
    cents,
    inTune: Math.abs(cents) <= IN_TUNE_CENTS,
  };
}

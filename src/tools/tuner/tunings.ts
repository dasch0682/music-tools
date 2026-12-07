import { centsBetween, midiToFrequency } from '../../core/music';

/**
 * String presets of the Tuner (SPEC §9: guitar standard + common alternates, bass, ukulele,
 * violin family). Strings are listed in the order players name the tuning (e.g. E A D G B E),
 * which is low to high pitch except for the re-entrant standard ukulele (G C E A), whose G string
 * is the high G4. Notes are concert pitch, MIDI numbers (C4 = middle C = 60).
 */
export interface Tuning {
  id: string;
  /** i18n key of the tuning's name. */
  labelKey: string;
  /** Target strings, concert pitch MIDI numbers, in the order players name them. */
  strings: readonly number[];
}

/** No preset: plain chromatic tuner (T15 behaviour). */
export const CHROMATIC = 'chromatic';

export const TUNINGS: readonly Tuning[] = [
  // Guitar: standard E2 A2 D3 G3 B3 E4 and common alternates.
  { id: 'guitar.standard', labelKey: 'tuner.tuning.guitar.standard', strings: [40, 45, 50, 55, 59, 64] },
  { id: 'guitar.dropD', labelKey: 'tuner.tuning.guitar.dropD', strings: [38, 45, 50, 55, 59, 64] },
  { id: 'guitar.halfDown', labelKey: 'tuner.tuning.guitar.halfDown', strings: [39, 44, 49, 54, 58, 63] },
  { id: 'guitar.dadgad', labelKey: 'tuner.tuning.guitar.dadgad', strings: [38, 45, 50, 55, 57, 62] },
  { id: 'guitar.openG', labelKey: 'tuner.tuning.guitar.openG', strings: [38, 43, 50, 55, 59, 62] },
  { id: 'guitar.openD', labelKey: 'tuner.tuning.guitar.openD', strings: [38, 45, 50, 54, 57, 62] },
  // Bass guitar: E1 A1 D2 G2; five strings add a low B0.
  { id: 'bass.4', labelKey: 'tuner.tuning.bass.4', strings: [28, 33, 38, 43] },
  { id: 'bass.5', labelKey: 'tuner.tuning.bass.5', strings: [23, 28, 33, 38, 43] },
  // Ukulele: standard re-entrant G4 C4 E4 A4; baritone D3 G3 B3 E4.
  { id: 'ukulele.standard', labelKey: 'tuner.tuning.ukulele.standard', strings: [67, 60, 64, 69] },
  { id: 'ukulele.baritone', labelKey: 'tuner.tuning.ukulele.baritone', strings: [50, 55, 59, 64] },
  // Violin family (fifths) and double bass (fourths).
  { id: 'violin', labelKey: 'tuner.tuning.violin', strings: [55, 62, 69, 76] },
  { id: 'viola', labelKey: 'tuner.tuning.viola', strings: [48, 55, 62, 69] },
  { id: 'cello', labelKey: 'tuner.tuning.cello', strings: [36, 43, 50, 57] },
  { id: 'doubleBass', labelKey: 'tuner.tuning.doubleBass', strings: [28, 33, 38, 43] },
];

export type TuningId = typeof CHROMATIC | (typeof TUNINGS)[number]['id'];

/** The tuning with this id, or undefined for chromatic / an unknown id. */
export function tuningById(id: string): Tuning | undefined {
  return TUNINGS.find((t) => t.id === id);
}

/** Which target string a measured frequency belongs to, and how far off it is. */
export interface StringReading {
  /** Index in `Tuning.strings`. */
  index: number;
  /** Target note, concert MIDI. */
  midi: number;
  /** Target frequency, Hz (from the A4 reference). */
  target: number;
  /** Deviation from the target string in cents (positive = sharp; not limited to ±50). */
  cents: number;
}

/**
 * The target string nearest to `frequency` (smallest distance in cents), using the cascade's A4
 * reference. Ties go to the first string listed.
 */
export function nearestString(frequency: number, tuning: Tuning, a4: number): StringReading {
  let best: StringReading | undefined;
  tuning.strings.forEach((midi, index) => {
    const target = midiToFrequency(midi, a4);
    const cents = centsBetween(frequency, target);
    if (!best || Math.abs(cents) < Math.abs(best.cents)) best = { index, midi, target, cents };
  });
  if (!best) throw new RangeError('a tuning needs at least one string');
  return best;
}

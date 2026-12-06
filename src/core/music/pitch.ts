/** Pitch maths: MIDI note numbers, frequencies and cents. Pure, no UI. */

/** Default A4 reference in Hz. */
export const DEFAULT_A4 = 440;
/** MIDI note number of A4. */
export const A4_MIDI = 69;

/** Temperament hook (SPEC §5 A4/tuning): only equal temperament exists for now. */
export interface Temperament {
  readonly id: string;
  /** Frequency of `midi` (may be fractional) given the A4 reference in Hz. */
  frequency(midi: number, a4: number): number;
  /** Inverse of `frequency`: fractional MIDI number for a frequency. */
  midiOf(frequency: number, a4: number): number;
}

export const equalTemperament: Temperament = {
  id: 'equal',
  frequency: (midi, a4) => a4 * 2 ** ((midi - A4_MIDI) / 12),
  midiOf: (frequency, a4) => A4_MIDI + 12 * Math.log2(frequency / a4),
};

const temperaments = new Map<string, Temperament>([[equalTemperament.id, equalTemperament]]);

/** Register another temperament (later tickets). */
export function registerTemperament(t: Temperament): void {
  temperaments.set(t.id, t);
}

/** Look up a temperament; unknown ids fall back to equal. */
export function getTemperament(id: string | undefined): Temperament {
  return (id !== undefined && temperaments.get(id)) || equalTemperament;
}

/** Frequency in Hz of a (possibly fractional) MIDI note. */
export function midiToFrequency(
  midi: number,
  a4: number = DEFAULT_A4,
  temperament: Temperament = equalTemperament,
): number {
  return temperament.frequency(midi, a4);
}

/** Fractional MIDI note of a frequency in Hz. Throws for non-positive or non-finite input. */
export function frequencyToMidi(
  frequency: number,
  a4: number = DEFAULT_A4,
  temperament: Temperament = equalTemperament,
): number {
  if (!Number.isFinite(frequency) || frequency <= 0) {
    throw new RangeError('frequency must be a positive number');
  }
  return temperament.midiOf(frequency, a4);
}

/** Cents from `reference` to `frequency` (positive = sharp). */
export function centsBetween(frequency: number, reference: number): number {
  return 1200 * Math.log2(frequency / reference);
}

export interface NearestNote {
  /** Nearest whole MIDI note. */
  midi: number;
  /** Deviation of the input from that note in cents, in [-50, 50]. */
  cents: number;
}

/** Nearest note to a frequency and how far off it is. */
export function nearestNote(
  frequency: number,
  a4: number = DEFAULT_A4,
  temperament: Temperament = equalTemperament,
): NearestNote {
  const exact = frequencyToMidi(frequency, a4, temperament);
  const midi = Math.round(exact);
  return { midi, cents: centsBetween(frequency, midiToFrequency(midi, a4, temperament)) };
}

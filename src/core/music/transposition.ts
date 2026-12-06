/** Transposing instruments (SPEC §5 "transposition"). */

/** `concert` = non-transposing. B♭, E♭ and F instruments sound lower than written. */
export type Transposition = 'concert' | 'Bb' | 'Eb' | 'F';

export const TRANSPOSITIONS: readonly Transposition[] = ['concert', 'Bb', 'Eb', 'F'];

/**
 * Semitones the WRITTEN note is above the SOUNDING (concert) note.
 * B♭ instrument: written C sounds B♭ below, so written = concert + 2.
 * E♭ instrument: written C sounds E♭ below (a major 6th), so +9.
 * F instrument: written C sounds F below (a perfect 5th), so +7.
 */
export const WRITTEN_OFFSET: Record<Transposition, number> = {
  concert: 0,
  Bb: 2,
  Eb: 9,
  F: 7,
};

export function isTransposition(value: unknown): value is Transposition {
  return TRANSPOSITIONS.includes(value as Transposition);
}

/** MIDI number to show on the player's part for a sounding (concert) MIDI note. */
export function concertToWritten(concertMidi: number, t: Transposition): number {
  return concertMidi + WRITTEN_OFFSET[t];
}

/** Sounding (concert) MIDI note for a written one. */
export function writtenToConcert(writtenMidi: number, t: Transposition): number {
  return writtenMidi - WRITTEN_OFFSET[t];
}

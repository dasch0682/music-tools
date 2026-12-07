/**
 * Time signature and accents of the Metronome (T18, SPEC §9). A bar has `beats` beats of note
 * value `unit` (2 = half, 4 = quarter, 8 = eighth, 16 = sixteenth). Odd meters (5/4, 7/8,
 * 11/8 …) are any beat count; their grouping (e.g. 2+2+3) is set with the accents.
 */
export const ACCENTS = ['loud', 'normal', 'soft', 'off'] as const;
export type Accent = (typeof ACCENTS)[number];

export const MIN_BEATS = 1;
export const MAX_BEATS = 16;
export const BEAT_UNITS: readonly number[] = [2, 4, 8, 16];

export const isAccent = (v: unknown): v is Accent =>
  typeof v === 'string' && (ACCENTS as readonly string[]).includes(v);

/** Accent of beat `index` when none is stored: the first beat loud, the others normal. */
export const defaultAccent = (index: number): Accent => (index === 0 ? 'loud' : 'normal');

/**
 * Accents of a bar of `beats` beats from a stored list: stored values are kept by position,
 * missing or invalid ones read as the default. So changing the beat count keeps the pattern
 * of the beats that remain.
 */
export function accentsFor(stored: unknown, beats: number): Accent[] {
  const list = Array.isArray(stored) ? (stored as unknown[]) : [];
  const n = clampBeats(beats);
  return Array.from({ length: n }, (_, i) => {
    const v = list[i];
    return isAccent(v) ? v : defaultAccent(i);
  });
}

/** Next accent when a beat is tapped: loud → normal → soft → off → loud. */
export function nextAccent(accent: Accent): Accent {
  return ACCENTS[(ACCENTS.indexOf(accent) + 1) % ACCENTS.length] ?? 'loud';
}

export function clampBeats(beats: number): number {
  if (!Number.isFinite(beats)) return 4;
  return Math.min(MAX_BEATS, Math.max(MIN_BEATS, Math.round(beats)));
}

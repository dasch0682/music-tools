/**
 * Subdivisions and swing of the Metronome (T19, SPEC §9). A subdivision splits every beat into
 * equal parts: `eighths` = 2, `triplets` = 3, `sixteenths` = 4 clicks per beat (named for a
 * quarter-note beat). Swing delays the off-beat parts of `eighths` and `sixteenths`.
 */
export const SUBDIVISIONS = ['none', 'eighths', 'triplets', 'sixteenths'] as const;
export type Subdivision = (typeof SUBDIVISIONS)[number];

/** Swing as the share of a pair taken by its first note, percent: 50 = straight. */
export const MIN_SWING = 50;
/** 75 % = 3:1 (dotted feel); 66.7 % is the 2:1 triplet feel. */
export const MAX_SWING = 75;

export const isSubdivision = (v: unknown): v is Subdivision =>
  typeof v === 'string' && (SUBDIVISIONS as readonly string[]).includes(v);

/** Whether swing changes this subdivision (it has pairs of equal parts). */
export const swings = (sub: Subdivision): boolean => sub === 'eighths' || sub === 'sixteenths';

export function clampSwing(swing: number): number {
  if (!Number.isFinite(swing)) return MIN_SWING;
  return Math.min(MAX_SWING, Math.max(MIN_SWING, swing));
}

/**
 * Start of each click within one beat, as a fraction of the beat (the first is always 0, the
 * beat itself). With swing `s` %, a pair's second note starts at `s` % of the pair.
 */
export function subdivisionOffsets(sub: Subdivision, swing: number = MIN_SWING): number[] {
  const s = clampSwing(swing) / 100;
  switch (sub) {
    case 'eighths':
      return [0, s];
    case 'triplets':
      return [0, 1 / 3, 2 / 3];
    case 'sixteenths':
      return [0, s / 2, 0.5, 0.5 + s / 2];
    default:
      return [0];
  }
}

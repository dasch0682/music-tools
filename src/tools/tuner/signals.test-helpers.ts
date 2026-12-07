/** Synthetic test signals for the tuner tests (no real audio in CI, AGENTS.md "Tests"). */

export const RATE = 48000;
export const BLOCK = 4096;

/** Deterministic pseudo-random numbers in [−1, 1) (mulberry32). */
export function noise(seed = 1): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

export interface ToneOptions {
  /** Amplitude of each harmonic (index 0 = fundamental). */
  harmonics?: readonly number[];
  amplitude?: number;
  /** White noise amplitude added on top. */
  noise?: number;
  /** Vibrato depth in cents and rate in Hz. */
  vibratoCents?: number;
  vibratoHz?: number;
  length?: number;
  rate?: number;
  /** Start offset in samples (different blocks of one note). */
  offset?: number;
  seed?: number;
}

/** A harmonic tone: sum of harmonics with random-free fixed phases, optional noise and vibrato. */
export function tone(frequency: number, o: ToneOptions = {}): Float32Array {
  const rate = o.rate ?? RATE;
  const length = o.length ?? BLOCK;
  const harmonics = o.harmonics ?? [1];
  const amp = o.amplitude ?? 0.5;
  const total = harmonics.reduce((s, h) => s + Math.abs(h), 0) || 1;
  const rnd = noise(o.seed ?? 7);
  const out = new Float32Array(length);
  let phase = 0;
  const offset = o.offset ?? 0;
  for (let i = 0; i < length; i++) {
    const t = (i + offset) / rate;
    const f =
      frequency *
      2 ** (((o.vibratoCents ?? 0) * Math.sin(2 * Math.PI * (o.vibratoHz ?? 5) * t)) / 1200);
    phase += (2 * Math.PI * f) / rate;
    let v = 0;
    harmonics.forEach((h, k) => {
      v += h * Math.sin((k + 1) * phase + k * 0.7);
    });
    out[i] = (amp * v) / total + (o.noise ?? 0) * rnd();
  }
  return out;
}

/** Sawtooth-like spectrum (1/k): bowed strings. */
export const STRING = Array.from({ length: 12 }, (_, k) => 1 / (k + 1));
/** Odd harmonics only (1/k): clarinet-like reed. */
export const CLARINET = Array.from({ length: 12 }, (_, k) => (k % 2 === 0 ? 1 / (k + 1) : 0.02));
/** Weak fundamental, strong 2nd–4th harmonics: male voice / low brass-like. */
export const VOICE = [0.2, 1, 0.8, 0.6, 0.3, 0.2, 0.1];
/** Near-sine with a little 2nd harmonic: flute. */
export const FLUTE = [1, 0.3, 0.1];

export const cents = (measured: number, expected: number) =>
  1200 * Math.log2(measured / expected);

/** The value, or a test failure when it is null/undefined. */
export function must<T>(value: T | null | undefined, what = 'value'): T {
  if (value === null || value === undefined) throw new Error(`expected a ${what}`);
  return value;
}

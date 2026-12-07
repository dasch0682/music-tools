/**
 * Pitch detection for the Tuner (T15). Pure maths, no Web Audio: it takes a block of samples
 * and returns the fundamental frequency, so it is unit-tested with synthetic signals.
 *
 * Algorithm: McLeod Pitch Method (MPM), from P. McLeod and G. Wyvill, "A Smarter Way to Find
 * Pitch", Proc. International Computer Music Conference (ICMC), 2005. Why this one and how it
 * is used: `docs/adr/0002-tuner-pitch-detection.md`.
 *
 * 1. Remove the DC offset of the block.
 * 2. Normalised square difference function (NSDF):
 *      n(τ) = 2·r(τ) / m(τ),  r(τ) = Σ x[j]·x[j+τ],  m(τ) = Σ (x[j]² + x[j+τ]²),
 *    j = 0 … N−1−τ. n is in [−1, 1]; 1 means the block repeats exactly every τ samples. r is
 *    computed for all lags at once by FFT autocorrelation (O(N log N)); m by a running sum.
 * 3. Peak picking: between each upward and the next downward zero crossing of n, keep the
 *    highest point ("key maximum"). Take the FIRST key maximum that reaches `k` times the
 *    highest one. Choosing the first (shortest period) rather than the highest avoids the
 *    octave-too-low errors of plain autocorrelation; `k` < 1 tolerates the slightly higher
 *    peaks at 2τ, 3τ that rich tones (bowed strings, reeds, voice) produce.
 * 4. Parabolic interpolation through the peak and its neighbours gives a sub-sample period,
 *    so the frequency is accurate to well under a cent for clean tones.
 * 5. The height of that peak is the "clarity" (0–1): how periodic the block is. Noise and
 *    breath have low clarity and are rejected.
 */

export interface PitchOptions {
  /** Lowest frequency searched, Hz. Default 30 (below a 5-string bass low B, 30.87 Hz). */
  minFrequency?: number;
  /** Highest frequency searched, Hz. Default 4200 (just above C8, 4186 Hz). */
  maxFrequency?: number;
  /** MPM peak threshold `k` (0–1). Default 0.9. */
  peakThreshold?: number;
  /** Minimum clarity to report a pitch (0–1). Default 0.8. */
  minClarity?: number;
}

export interface PitchResult {
  /** Fundamental frequency, Hz. */
  frequency: number;
  /** Periodicity of the block, 0–1 (NSDF peak height). */
  clarity: number;
}

export const DEFAULT_MIN_FREQUENCY = 30;
export const DEFAULT_MAX_FREQUENCY = 4200;
export const DEFAULT_PEAK_THRESHOLD = 0.9;
export const DEFAULT_MIN_CLARITY = 0.8;

/** Root mean square of a block (after removing its mean). */
export function rms(samples: ArrayLike<number>): number {
  const n = samples.length;
  if (n === 0) return 0;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i] ?? 0;
  mean /= n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = (samples[i] ?? 0) - mean;
    sum += v * v;
  }
  return Math.sqrt(sum / n);
}

/** Level of a block in dBFS (0 = full scale sine peak ≈ −3 dB RMS); −Infinity for silence. */
export function levelDb(samples: ArrayLike<number>): number {
  const r = rms(samples);
  return r > 0 ? 20 * Math.log10(r) : -Infinity;
}

/** In-place iterative radix-2 FFT. `re.length` must be a power of two. */
function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i] as number;
      re[i] = re[j] as number;
      re[j] = tr;
      const ti = im[i] as number;
      im[i] = im[j] as number;
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const br = re[b] as number;
        const bi = im[b] as number;
        const xr = br * cr - bi * ci;
        const xi = br * ci + bi * cr;
        re[b] = (re[a] as number) - xr;
        im[b] = (im[a] as number) - xi;
        re[a] = (re[a] as number) + xr;
        im[a] = (im[a] as number) + xi;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/**
 * Normalised square difference function n(τ) for τ = 0 … maxLag (step 2 above). Exported for
 * tests. The block's mean is removed first.
 */
export function nsdf(samples: ArrayLike<number>, maxLag: number): Float64Array {
  const n = samples.length;
  const lags = Math.max(0, Math.min(maxLag, n - 1));
  const out = new Float64Array(lags + 1);
  if (n === 0) return out;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += samples[i] ?? 0;
  mean /= n;
  let size = 1;
  while (size < 2 * n) size <<= 1;
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < n; i++) re[i] = (samples[i] ?? 0) - mean;
  const x = re.slice(0, n);
  // Autocorrelation r(τ) = IFFT(|FFT(x)|²), zero-padded to avoid wrap-around.
  fft(re, im, false);
  for (let i = 0; i < size; i++) {
    const a = re[i] as number;
    const b = im[i] as number;
    re[i] = a * a + b * b;
    im[i] = 0;
  }
  fft(re, im, true);
  // m(τ) by running sum: m(0) = 2Σx², m(τ+1) = m(τ) − x[τ]² − x[n−1−τ]².
  let m = 0;
  for (let i = 0; i < n; i++) m += 2 * (x[i] as number) * (x[i] as number);
  for (let tau = 0; tau <= lags; tau++) {
    const r = (re[tau] as number) / size;
    out[tau] = m > 1e-12 ? (2 * r) / m : 0;
    const a = x[tau] as number;
    const b = x[n - 1 - tau] as number;
    m -= a * a + b * b;
  }
  return out;
}

/**
 * Fundamental frequency of a block of samples, or null when the block is not periodic enough
 * (silence, noise) or its pitch is outside the searched range.
 */
export function detectPitch(
  samples: ArrayLike<number>,
  sampleRate: number,
  options: PitchOptions = {},
): PitchResult | null {
  const minF = options.minFrequency ?? DEFAULT_MIN_FREQUENCY;
  const maxF = options.maxFrequency ?? DEFAULT_MAX_FREQUENCY;
  const k = options.peakThreshold ?? DEFAULT_PEAK_THRESHOLD;
  const minClarity = options.minClarity ?? DEFAULT_MIN_CLARITY;
  if (!(sampleRate > 0) || samples.length < 4 || rms(samples) === 0) return null;

  const minLag = Math.max(1, Math.floor(sampleRate / maxF));
  // A period needs about half the block to be compared with itself.
  const maxLag = Math.min(Math.ceil(sampleRate / minF), Math.floor(samples.length / 2));
  if (maxLag <= minLag + 1) return null;
  const n = nsdf(samples, maxLag + 1);

  // Key maxima: highest point between an upward and the next downward zero crossing. They are
  // searched over every lag, and the range is applied to the chosen one, so a tone just outside
  // the range is rejected rather than reported as a sub-harmonic.
  const peaks: number[] = [];
  let tau = 1;
  while (tau < n.length && (n[tau] as number) > 0) tau++; // skip the lobe around τ = 0
  while (tau < n.length - 1) {
    while (tau < n.length - 1 && (n[tau] as number) <= 0) tau++;
    let best = -1;
    while (tau < n.length - 1 && (n[tau] as number) > 0) {
      if (best < 0 || (n[tau] as number) > (n[best] as number)) best = tau;
      tau++;
    }
    // Only a real local maximum (a lobe cut off at the end of the search is still rising).
    if (best > 0 && (n[best + 1] as number) < (n[best] as number)) peaks.push(best);
  }
  if (peaks.length === 0) return null;

  let highest = 0;
  for (const p of peaks) highest = Math.max(highest, n[p] as number);
  const chosen = peaks.find((p) => (n[p] as number) >= k * highest) ?? (peaks[0] as number);
  if (chosen < minLag || chosen > maxLag) return null;

  // Parabolic interpolation through (τ−1, τ, τ+1).
  const y0 = n[chosen - 1] as number;
  const y1 = n[chosen] as number;
  const y2 = n[chosen + 1] as number;
  const denom = y0 - 2 * y1 + y2;
  const shift = denom !== 0 ? (0.5 * (y0 - y2)) / denom : 0;
  const period = chosen + (Math.abs(shift) <= 1 ? shift : 0);
  const clarity = Math.min(1, y1 - 0.25 * (y0 - y2) * shift);

  if (clarity < minClarity) return null;
  const frequency = sampleRate / period;
  if (frequency < minF || frequency > maxF) return null;
  return { frequency, clarity };
}

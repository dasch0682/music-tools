# ADR 0002 — Tuner pitch detection

- Status: accepted (T15)
- Date: 2026-12-07
- Code: `src/tools/tuner/pitch.ts` (detector), `tracker.ts` (gate, smoothing, hold),
  `listener.ts` (microphone), `reading.ts` (note, cents, A4, transposition).

## Context

The Tuner's Listen mode (SPEC §9) must measure the pitch of wind instruments, strings and the
voice from the microphone, chromatically, and show the nearest note and the offset in cents.
These sources differ: a flute is close to a sine; a clarinet has mostly odd harmonics; bowed
strings have a rich spectrum where upper harmonics can be stronger than the fundamental; a low
voice often has a weak fundamental. The detector must give the right octave for all of them,
be accurate to about a cent, ignore room noise, and run on phones in the main thread at display
rate.

## Options

- **Zero crossings**: cheap, but wrong for any tone with strong harmonics.
- **FFT peak picking** (strongest bin, optionally harmonic product spectrum): resolution is
  limited by the bin width (about 11.7 Hz at 4096 samples / 48 kHz, i.e. tens of cents at low
  notes) and picks a harmonic when it is stronger than the fundamental.
- **Plain autocorrelation**: finds the period, but its highest peak is often at 2 or 3 periods
  (octave-too-low errors) and depends on the signal's loudness.
- **YIN** (de Cheveigné and Kawahara, 2002): difference function with cumulative mean
  normalisation and an absolute threshold; good accuracy, widely used.
- **McLeod Pitch Method (MPM)** (McLeod and Wyvill, "A Smarter Way to Find Pitch", ICMC 2005):
  normalised square difference function (NSDF) and "first key maximum above k × highest" peak
  picking; designed for musical instruments and voice, gives a clarity value (0–1) that
  separates tones from noise.

## Decision

Use **MPM** on blocks of 4096 samples taken from an `AnalyserNode` once per animation frame:

1. Remove the block's DC offset.
2. NSDF `n(τ) = 2·r(τ) / m(τ)` with `r` the autocorrelation (computed by FFT, zero-padded, so
   O(N log N)) and `m(τ) = Σ (x[j]² + x[j+τ]²)` by running sum. `n` lies in [−1, 1] and does not
   depend on loudness.
3. Key maxima: the highest point of each positive lobe of `n` after the first zero crossing.
   Take the first one that reaches `k = 0.9` × the highest key maximum. Taking the first
   (shortest period) one avoids octave-too-low errors; `k < 1` tolerates the slightly higher
   peaks rich tones produce at 2 and 3 periods.
4. Parabolic interpolation through the peak gives a sub-sample period.
5. The interpolated peak height is the clarity; below 0.8 nothing is reported (noise, breath).
6. Search range 30–4200 Hz (below a 5-string bass low B, 30.87 Hz; above C8, 4186 Hz). The
   range is applied to the chosen peak, so a tone outside it is rejected rather than reported
   as a sub-harmonic. 4096 samples hold two periods of 30 Hz at 48 kHz.

On top of the detector (`tracker.ts`):

- **Noise gate** (the sensitivity setting, `tuner.sensitivity` 0–100): blocks quieter than the
  threshold (−20 dBFS RMS at 0, −80 dBFS at 100, −50 at the default 50) are ignored.
- **Median of the last 5 pitches**: drops single stray blocks (an octave slip at a bow change,
  an attack transient). A new note is shown once two blocks agree on it.
- **Hold** of 400 ms: the needle does not fall back to rest between two notes.

The microphone is opened without browser voice processing (`processing: false` in the audio
core: no echo cancellation, noise suppression or automatic gain), which would otherwise alter
the signal.

The note shown is the nearest equal-temperament note for the A4 reference of the settings
cascade (`core.music.a4`), written for the transposition of the cascade
(`core.music.transposition`); the cents offset does not depend on the transposition.
"In tune" on the display means within ±5 cents.

## Evidence and unknowns

- Unit tests (`pitch.test.ts`, synthetic signals at 48 and 44.1 kHz): pure tones from 41.2 Hz
  to 3520 Hz within 0.5 cent; string-like (1/k harmonics), clarinet-like (odd harmonics),
  flute-like and voice-like (weak fundamental) tones in the right octave within 1 cent; within
  3 cents with added white noise (about 20 dB SNR); white noise and silence give no pitch.
- E2E (`e2e/tuner.spec.ts`): Chromium's fake microphone playing a generated 220 Hz tone shows
  A3 in the running app.
- **Not verified**: recordings of real instruments and voices, real phone microphones, CPU
  cost on low-end phones. The constants (k = 0.9, clarity 0.8, median 5, hold 400 ms, gate
  range) are common starting values, not tuned on real recordings. Very low notes (below about
  40 Hz) through phone microphones may not be picked up at all; unknown until tried.

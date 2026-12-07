/**
 * Pure timing maths of the Player: seek positions, the A–B loop and playback speed.
 * Times are in seconds of the media (not of the audio clock).
 */

/** A–B loop: playback that reaches `b` jumps back to `a` (`a < b`). */
export interface LoopRange {
  a: number;
  b: number;
}

/** Shortest A–B loop accepted, in seconds. */
export const MIN_LOOP_SECONDS = 0.05;

/** Playback speed range (1 = normal). Pitch is kept (see docs/adr/0003-player-speed.md). */
export const SPEED_MIN = 0.25;
export const SPEED_MAX = 2;
export const SPEED_STEP = 0.05;
export const SPEED_DEFAULT = 1;

/** Seek step for the arrow keys on the waveform, in seconds. */
export const SEEK_STEP_SECONDS = 5;

const finite = (v: number, fallback: number) => (Number.isFinite(v) ? v : fallback);

export function clampSpeed(speed: number): number {
  const s = finite(speed, SPEED_DEFAULT);
  const stepped = Math.round(s / SPEED_STEP) * SPEED_STEP;
  return Math.min(SPEED_MAX, Math.max(SPEED_MIN, Number(stepped.toFixed(2))));
}

/** A time clamped to the media (0…duration; 0 when the duration is unknown). */
export function clampTime(time: number, duration: number): number {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0;
  return Math.min(d, Math.max(0, finite(time, 0)));
}

/** Time at a horizontal position on the waveform (`ratio` 0 = start, 1 = end). */
export function timeAtRatio(ratio: number, duration: number): number {
  return clampTime(finite(ratio, 0) * duration, duration);
}

/** Position of `time` on the waveform, 0…1. */
export function ratioAtTime(time: number, duration: number): number {
  return Number.isFinite(duration) && duration > 0 ? clampTime(time, duration) / duration : 0;
}

/**
 * The loop for points A and B (in either order, clamped to the media), or undefined while a
 * point is missing or the two are closer than `MIN_LOOP_SECONDS`.
 */
export function loopRange(
  a: number | undefined,
  b: number | undefined,
  duration: number,
): LoopRange | undefined {
  if (a === undefined || b === undefined) return undefined;
  const x = clampTime(a, duration);
  const y = clampTime(b, duration);
  const range = { a: Math.min(x, y), b: Math.max(x, y) };
  return range.b - range.a >= MIN_LOOP_SECONDS ? range : undefined;
}

/**
 * Where playback must jump while the loop is on: back to A once `time` reaches B, otherwise
 * nowhere (`undefined`). Before A, playback runs on into the loop.
 */
export function loopJump(time: number, loop: LoopRange | undefined): number | undefined {
  if (!loop) return undefined;
  return time >= loop.b ? loop.a : undefined;
}

/** Where to start playing: at A when the loop is on and `time` is outside it. */
export function startTime(time: number, loop: LoopRange | undefined): number {
  if (!loop) return time;
  return time < loop.a || time >= loop.b ? loop.a : time;
}

/**
 * `m:ss`, or `m:ss.t` with `tenths` (minutes not padded). Unknown or negative times show as
 * `0:00`. Digits only: no words to translate.
 */
export function formatTime(seconds: number, tenths = false): string {
  const scale = tenths ? 10 : 1;
  const units = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds * scale + 1e-6) : 0;
  const total = Math.floor(units / scale);
  const m = Math.floor(total / 60);
  const s = String(total % 60).padStart(2, '0');
  return tenths ? `${m}:${s}.${units % scale}` : `${m}:${s}`;
}

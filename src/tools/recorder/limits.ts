/**
 * Size limits while recording (SPEC §7, §13 D12, D14). Pure arithmetic.
 *
 * Proposal (open question in the PR, D14): a recording that reaches the per-file limit (or the
 * room left before the data space limit) is stopped automatically and saved, with a notice. It
 * is not refused afterwards: the take up to that point is kept. If the browser still makes a file
 * over the limit, the store refuses it and the recorder offers to download it instead.
 */

/** `MediaRecorder` delivers data every this many milliseconds (`start(timeslice)`). */
export const SLICE_MS = 1000;

/**
 * Slices of head room kept below the cap: the encoder may run above its target bit rate, and the
 * file is closed after the last slice arrives.
 */
export const SAFETY_SLICES = 2;

/** Bytes per second at a bit rate (bits per second). */
export const bytesPerSecond = (bitrate: number): number => bitrate / 8;

/** Expected bytes of one slice at a bit rate. */
export const sliceBytes = (bitrate: number, sliceMs: number = SLICE_MS): number =>
  (bytesPerSecond(bitrate) * sliceMs) / 1000;

/** Room needed to start recording at all. */
export const minStartBytes = (bitrate: number, sliceMs: number = SLICE_MS): number =>
  SAFETY_SLICES * sliceBytes(bitrate, sliceMs);

export type CapReason = 'file' | 'space';

export interface RecordingCap {
  /** Largest size the recording may reach. */
  bytes: number;
  /** Which limit sets it: the per-file limit, or the room before the data space limit. */
  reason: CapReason;
}

/** The cap for one recording: the smaller of the per-file limit and the room left. */
export function recordingCap(maxFileBytes: number, roomLeftBytes: number): RecordingCap {
  const room = Math.max(0, roomLeftBytes);
  return room < maxFileBytes
    ? { bytes: room, reason: 'space' }
    : { bytes: Math.max(0, maxFileBytes), reason: 'file' };
}

/**
 * True when the next slices could pass the cap: stop now, so the saved file stays under it.
 */
export function shouldAutoStop(
  recordedBytes: number,
  capBytes: number,
  bitrate: number,
  sliceMs: number = SLICE_MS,
): boolean {
  return recordedBytes + SAFETY_SLICES * sliceBytes(bitrate, sliceMs) > capBytes;
}

/** About how many whole minutes fit in `bytes` at `bitrate` (for the hint; arithmetic only). */
export function minutesFor(bytes: number, bitrate: number): number {
  if (bitrate <= 0) return 0;
  return Math.floor(bytes / bytesPerSecond(bitrate) / 60);
}

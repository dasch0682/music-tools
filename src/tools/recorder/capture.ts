/**
 * Recording from a microphone stream with `MediaRecorder` (SPEC §9 Recorder, §13 D14). The
 * browser parts are passed in (`CaptureEnv`), so the logic is tested without a real device.
 *
 * Data arrives in slices (`SLICE_MS`); the size so far is checked after every slice and the
 * recording stops by itself before it can pass its cap (`shouldAutoStop`).
 */
import { RECORDING_BITRATE, chooseFormat, type RecordingFormat } from './format';
import { SLICE_MS, shouldAutoStop } from './limits';

/** The part of `MediaRecorder` used here. */
export interface RecorderLike {
  readonly state: 'inactive' | 'recording' | 'paused';
  readonly mimeType: string;
  ondataavailable: ((event: { data: Blob }) => void) | null;
  onstop: (() => void) | null;
  onerror: ((event: unknown) => void) | null;
  start(timeslice?: number): void;
  stop(): void;
}

export interface CaptureEnv {
  isTypeSupported(type: string): boolean;
  create(
    stream: MediaStream,
    options: { mimeType?: string; audioBitsPerSecond: number },
  ): RecorderLike;
  /** Wall clock in ms (duration of the take). */
  now(): number;
}

/** The browser's `MediaRecorder`, or undefined when it has none. */
export function browserCaptureEnv(): CaptureEnv | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  return {
    isTypeSupported: (type) =>
      typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(type),
    create: (stream, options) =>
      new MediaRecorder(stream, options) as unknown as RecorderLike,
    now: () => Date.now(),
  };
}

export interface CaptureOptions {
  /** Largest size the file may reach (bytes); the recording stops before it. */
  capBytes: number;
  bitrate?: number;
  sliceMs?: number;
  /** Bytes recorded so far, after every slice. */
  onProgress?: (bytes: number) => void;
  /** The recording stopped by itself at the cap. `stop()` still gives the result. */
  onAutoStop?: () => void;
}

export interface CaptureResult {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
  /** True when it stopped at the cap. */
  autoStopped: boolean;
}

export interface Capture {
  readonly format: RecordingFormat;
  /** Stop (if still running) and get the recording. */
  stop(): Promise<CaptureResult>;
  /** Milliseconds since the start (until stopped). */
  elapsedMs(): number;
}

export function startCapture(
  env: CaptureEnv,
  stream: MediaStream,
  options: CaptureOptions,
): Capture {
  const bitrate = options.bitrate ?? RECORDING_BITRATE;
  const sliceMs = options.sliceMs ?? SLICE_MS;
  const format = chooseFormat((type) => env.isTypeSupported(type));
  const recorder = env.create(stream, {
    ...(format.mimeType ? { mimeType: format.mimeType } : {}),
    audioBitsPerSecond: bitrate,
  });
  const chunks: Blob[] = [];
  let bytes = 0;
  let autoStopped = false;
  const startedAt = env.now();
  let stoppedAt: number | undefined;

  let finish: (r: CaptureResult) => void = () => undefined;
  const done = new Promise<CaptureResult>((resolve) => (finish = resolve));

  const close = () => {
    stoppedAt ??= env.now();
    const mimeType = recorder.mimeType || format.mimeType || chunks[0]?.type || '';
    finish({
      blob: new Blob(chunks, mimeType ? { type: mimeType } : {}),
      mimeType,
      durationSeconds: Math.max(0, (stoppedAt - startedAt) / 1000),
      autoStopped,
    });
  };

  recorder.ondataavailable = (e) => {
    if (!e.data || e.data.size === 0) return;
    chunks.push(e.data);
    bytes += e.data.size;
    options.onProgress?.(bytes);
    if (!autoStopped && recorder.state === 'recording') {
      if (shouldAutoStop(bytes, options.capBytes, bitrate, sliceMs)) {
        autoStopped = true;
        stoppedAt = env.now();
        recorder.stop();
        options.onAutoStop?.();
      }
    }
  };
  recorder.onstop = close;
  // An error ends the recording; what was recorded so far is kept.
  recorder.onerror = () => {
    if (recorder.state !== 'inactive') recorder.stop();
    else close();
  };
  recorder.start(sliceMs);

  return {
    format,
    stop() {
      if (recorder.state !== 'inactive') {
        stoppedAt ??= env.now();
        recorder.stop();
      }
      return done;
    },
    elapsedMs: () => (stoppedAt ?? env.now()) - startedAt,
  };
}

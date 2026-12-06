/**
 * Audio core API (contract only; real engine is T13, #13).
 * One AudioContext for the whole app. No UI in this area.
 */
export type AudioState = 'locked' | 'running' | 'suspended' | 'closed' | 'unavailable';

export type MicResult =
  { ok: true; stream: MediaStream } | { ok: false; reason: 'denied' | 'unavailable' | 'error' };

export type Cancel = () => void;

export interface AudioCoreApi {
  readonly state: AudioState;
  /** Shared context, or null until unlocked (or when unavailable). */
  readonly context: AudioContext | null;
  /** Create/resume the context. Must be called from a user gesture. */
  unlock(): Promise<AudioState>;
  /** Ask for the microphone; never throws, returns the reason on failure. */
  requestMic(): Promise<MicResult>;
  releaseMic(): void;
  /**
   * Register a callback that silences a sound source. `stopAll()` (called when leaving a tab)
   * runs every registered callback. Returns an unregister function.
   */
  onStop(stop: () => void): Cancel;
  stopAll(): void;
  /** Audio clock in seconds (the context's `currentTime`). */
  now(): number;
  /** Run `callback(time)` ahead of `time` (audio-clock seconds); `time` is the exact target. */
  scheduleAt(time: number, callback: (time: number) => void): Cancel;
  /** Output latency in seconds, or null when the browser does not report it. */
  outputLatency(): number | null;
}

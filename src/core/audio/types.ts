/**
 * Audio core API. Real engine: `createAudioCore` (`engine.ts`, T13); in-memory stub: `stub.ts`.
 * One AudioContext for the whole app. No UI in this area.
 */
export type AudioState = 'locked' | 'running' | 'suspended' | 'closed' | 'unavailable';

export type MicResult =
  { ok: true; stream: MediaStream } | { ok: false; reason: 'denied' | 'unavailable' | 'error' };

export interface MicOptions {
  /**
   * Browser voice processing (echo cancellation, noise suppression, auto gain), i.e. the
   * `getUserMedia` audio constraints. A tuner usually wants it off. Default: off.
   */
  processing?: boolean;
}

export type Cancel = () => void;

/**
 * Look-ahead scheduling (T18): a timer calls `fill` often; `fill` schedules every event
 * whose time is before `until` (audio-clock seconds) with `AudioNode.start(time)`, which is
 * what makes timing sample-accurate. Defaults: 25 ms timer interval, 0.1 s look-ahead.
 */
export interface LookaheadOptions {
  /** Seconds ahead of `now()` to schedule. */
  lookahead?: number;
  /** Timer period in milliseconds. */
  interval?: number;
}

export interface AudioCoreApi {
  readonly state: AudioState;
  /** Called on every state change (e.g. the browser suspends the context). */
  onStateChange(listener: (state: AudioState) => void): Cancel;
  /** Shared context, or null until unlocked (or when unavailable). */
  readonly context: AudioContext | null;
  /** Create/resume the context. Must be called from a user gesture. */
  unlock(): Promise<AudioState>;
  /** Ask for the microphone; never throws, returns the reason on failure. */
  requestMic(options?: MicOptions): Promise<MicResult>;
  releaseMic(): void;
  /**
   * Register a callback that silences a sound source owned by `owner` (a tool id).
   * The shell calls `stop(toolId)` when leaving that tool's tab ("stop on leave", SPEC §3),
   * and `stopAll()` e.g. when leaving a preset. Returns an unregister function.
   */
  onStop(owner: string, stop: () => void): Cancel;
  stop(owner: string): void;
  stopAll(): void;
  /** Audio clock in seconds (the context's `currentTime`). */
  now(): number;
  /** Start a look-ahead scheduling loop. `fill(until)` must schedule events up to `until`. */
  lookahead(fill: (until: number) => void, options?: LookaheadOptions): Cancel;
  /**
   * Run `callback` on the main thread close to audio time `time` (for visuals such as the
   * beat indicator). Not sample-accurate: never use it to start sounds.
   */
  atTime(time: number, callback: (time: number) => void): Cancel;
  /** Output latency in seconds, or null when the browser does not report it. */
  outputLatency(): number | null;
}

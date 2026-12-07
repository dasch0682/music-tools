import { createLookahead } from './lookahead';
import type { AudioCoreApi, AudioState, MicOptions, MicResult } from './types';

/** Look-ahead defaults (T13): timer every 25 ms, schedule 0.1 s ahead of the audio clock. */
export const DEFAULT_LOOKAHEAD_SECONDS = 0.1;
export const DEFAULT_LOOKAHEAD_INTERVAL_MS = 25;

/** Browser voice processing is off unless asked for: raw input suits pitch detection. */
export const DEFAULT_MIC_PROCESSING = false;

/** What the engine needs from the browser; injectable so tests run without audio devices. */
export interface AudioEnvironment {
  /** Creates the shared context, or null when Web Audio is missing. */
  createContext: (() => AudioContext) | null;
  /** `navigator.mediaDevices`, or null when there is no microphone API. */
  mediaDevices: Pick<MediaDevices, 'getUserMedia'> | null;
}

export function browserAudioEnvironment(): AudioEnvironment {
  const Ctor = typeof AudioContext === 'function' ? AudioContext : null;
  const devices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
  return {
    createContext: Ctor ? () => new Ctor({ latencyHint: 'interactive' }) : null,
    mediaDevices: devices && typeof devices.getUserMedia === 'function' ? devices : null,
  };
}

/** Maps the context's state to ours. Safari may report `interrupted` (e.g. a phone call). */
export function toAudioState(state: string): AudioState {
  if (state === 'running') return 'running';
  if (state === 'closed') return 'closed';
  return 'suspended';
}

/** Maps a `getUserMedia` failure to a reason a tool can show. */
export function micErrorReason(error: unknown): 'denied' | 'unavailable' | 'error' {
  const name = error instanceof Error || error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError' || name === 'NotReadableError')
    return 'unavailable';
  return 'error';
}

/**
 * The app's one audio engine. Starts `locked`: no context exists until `unlock()` is called
 * from a user gesture (browsers refuse to start audio otherwise).
 */
export function createAudioCore(env: AudioEnvironment = browserAudioEnvironment()): AudioCoreApi {
  let state: AudioState = env.createContext ? 'locked' : 'unavailable';
  let context: AudioContext | null = null;
  let mic: { stream: MediaStream; processing: boolean } | null = null;
  const stateListeners = new Set<(s: AudioState) => void>();
  const stops = new Map<string, Set<() => void>>();

  const setState = (next: AudioState) => {
    if (next === state) return;
    state = next;
    for (const l of [...stateListeners]) l(next);
  };

  const now = () => context?.currentTime ?? 0;

  const runStops = (set: Set<() => void> | undefined) => {
    for (const stop of [...(set ?? [])]) {
      // One failing source must not keep the others sounding.
      try {
        stop();
      } catch (e) {
        console.error(e);
      }
    }
  };

  const ensureContext = (): AudioContext | null => {
    if (context && context.state !== 'closed') return context;
    if (!env.createContext) return null;
    try {
      const ctx = env.createContext();
      ctx.addEventListener('statechange', () => {
        if (context === ctx) setState(toAudioState(ctx.state));
      });
      context = ctx;
      return ctx;
    } catch (e) {
      console.error(e);
      return null;
    }
  };

  return {
    get state() {
      return state;
    },
    onStateChange: (listener) => {
      stateListeners.add(listener);
      return () => void stateListeners.delete(listener);
    },
    get context() {
      return context;
    },
    unlock: async () => {
      const ctx = ensureContext();
      if (!ctx) {
        setState('unavailable');
        return state;
      }
      if (ctx.state !== 'running') {
        try {
          await ctx.resume();
        } catch (e) {
          console.error(e);
        }
      }
      setState(toAudioState(ctx.state));
      return state;
    },
    requestMic: async (options: MicOptions = {}): Promise<MicResult> => {
      const processing = options.processing ?? DEFAULT_MIC_PROCESSING;
      if (mic && mic.processing === processing && mic.stream.active) {
        return { ok: true, stream: mic.stream };
      }
      if (!env.mediaDevices) return { ok: false, reason: 'unavailable' };
      try {
        const stream = await env.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: processing,
            noiseSuppression: processing,
            autoGainControl: processing,
          },
        });
        // Only one stream at a time: drop the one with the other processing setting.
        if (mic) for (const track of mic.stream.getTracks()) track.stop();
        mic = { stream, processing };
        return { ok: true, stream };
      } catch (e) {
        return { ok: false, reason: micErrorReason(e) };
      }
    },
    releaseMic: () => {
      if (!mic) return;
      for (const track of mic.stream.getTracks()) track.stop();
      mic = null;
    },
    onStop: (owner, stop) => {
      const set = stops.get(owner) ?? new Set();
      set.add(stop);
      stops.set(owner, set);
      return () => void set.delete(stop);
    },
    stop: (owner) => runStops(stops.get(owner)),
    stopAll: () => {
      for (const set of [...stops.values()]) runStops(set);
    },
    now,
    lookahead: (
      fill,
      { lookahead = DEFAULT_LOOKAHEAD_SECONDS, interval = DEFAULT_LOOKAHEAD_INTERVAL_MS } = {},
    ) => createLookahead(now, fill, lookahead, interval),
    atTime: (time, callback) => {
      const id = setTimeout(() => callback(time), Math.max(0, (time - now()) * 1000));
      return () => clearTimeout(id);
    },
    outputLatency: () => {
      if (!context) return null;
      const out = (context as { outputLatency?: unknown }).outputLatency;
      if (typeof out !== 'number' || !Number.isFinite(out)) return null;
      const base = Number.isFinite(context.baseLatency) ? context.baseLatency : 0;
      return out + base;
    },
  };
}

/**
 * Resumes a context the browser suspended (e.g. after an interruption) on the next pointer or
 * key input. It never creates the context: that stays up to a tool's play/listen gesture.
 */
export function resumeOnGesture(audio: AudioCoreApi, target: EventTarget = window): () => void {
  const events = ['pointerdown', 'keydown', 'touchend'] as const;
  const onGesture = () => {
    if (audio.state === 'suspended') void audio.unlock();
  };
  for (const e of events) target.addEventListener(e, onGesture, { passive: true });
  return () => {
    for (const e of events) target.removeEventListener(e, onGesture);
  };
}

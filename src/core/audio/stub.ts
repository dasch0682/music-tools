import type { AudioCoreApi, AudioState } from './types';

/**
 * STUB of the audio core: no real AudioContext, no sound, no mic. The clock follows wall time.
 * T13 (#13) replaces it with the real engine. Stub timings (25 ms / 0.1 s) are placeholders.
 */
export function createStubAudio(): AudioCoreApi {
  let state: AudioState = 'locked';
  const stateListeners = new Set<(s: AudioState) => void>();
  const stops = new Map<string, Set<() => void>>();
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;

  return {
    get state() {
      return state;
    },
    onStateChange: (listener) => {
      stateListeners.add(listener);
      return () => void stateListeners.delete(listener);
    },
    context: null,
    unlock: async () => {
      state = 'running';
      stateListeners.forEach((l) => l(state));
      return state;
    },
    requestMic: async () => ({ ok: false, reason: 'unavailable' }),
    releaseMic: () => {},
    onStop: (owner, stop) => {
      const set = stops.get(owner) ?? new Set();
      set.add(stop);
      stops.set(owner, set);
      return () => void set.delete(stop);
    },
    stop: (owner) => stops.get(owner)?.forEach((s) => s()),
    stopAll: () => stops.forEach((set) => set.forEach((s) => s())),
    now,
    lookahead: (fill, { lookahead = 0.1, interval = 25 } = {}) => {
      const tick = () => fill(now() + lookahead);
      tick();
      const id = setInterval(tick, interval);
      return () => clearInterval(id);
    },
    atTime: (time, callback) => {
      const id = setTimeout(() => callback(time), Math.max(0, (time - now()) * 1000));
      return () => clearTimeout(id);
    },
    outputLatency: () => null,
  };
}

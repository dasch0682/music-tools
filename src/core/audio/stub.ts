import type { AudioCoreApi, AudioState } from './types';

/**
 * STUB of the audio core: no real AudioContext, no sound, no mic. The clock follows wall time.
 * T13 (#13) replaces it with the real engine.
 */
export function createStubAudio(): AudioCoreApi {
  let state: AudioState = 'locked';
  const stops = new Set<() => void>();
  const t0 = performance.now();
  const now = () => (performance.now() - t0) / 1000;

  return {
    get state() {
      return state;
    },
    context: null,
    unlock: async () => (state = 'running'),
    requestMic: async () => ({ ok: false, reason: 'unavailable' }),
    releaseMic: () => {},
    onStop: (stop) => {
      stops.add(stop);
      return () => void stops.delete(stop);
    },
    stopAll: () => stops.forEach((s) => s()),
    now,
    scheduleAt: (time, callback) => {
      const id = setTimeout(() => callback(time), Math.max(0, (time - now()) * 1000));
      return () => clearTimeout(id);
    },
    outputLatency: () => null,
  };
}

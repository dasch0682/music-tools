import { createStubAudio, type AudioCoreApi, type MicResult } from '../../core/audio';
import { RATE } from './signals.test-helpers';

/**
 * Audio core whose "microphone" plays `signal()` (no real devices in CI). Built on the stub
 * (stop callbacks, unlock) with a fake context: source → analyser that returns the signal.
 */
export interface FakeAudio extends AudioCoreApi {
  micRequests: number;
  micReleases: number;
}

export function fakeAudio(
  signal: () => Float32Array,
  mic: MicResult['ok'] | 'denied' = true,
): FakeAudio {
  const stub = createStubAudio();
  const context = {
    sampleRate: RATE,
    createMediaStreamSource: () => ({ connect: () => undefined, disconnect: () => undefined }),
    createAnalyser: () => ({
      fftSize: 2048,
      getFloatTimeDomainData(buffer: Float32Array) {
        buffer.set(signal().subarray(0, buffer.length));
      },
    }),
  } as unknown as AudioContext;
  const fake: FakeAudio = Object.assign(Object.create(stub) as AudioCoreApi, {
    micRequests: 0,
    micReleases: 0,
    context,
    requestMic: async (): Promise<MicResult> => {
      fake.micRequests++;
      return mic === true
        ? { ok: true, stream: {} as MediaStream }
        : { ok: false, reason: mic === 'denied' ? 'denied' : 'unavailable' };
    },
    releaseMic: () => {
      fake.micReleases++;
    },
  });
  return fake;
}

/** Manual animation frames: `tick()` runs the pending callbacks. */
export function manualFrames() {
  let queue: ((t: number) => void)[] = [];
  let time = 0;
  return {
    request(cb: (t: number) => void) {
      queue.push(cb);
      return queue.length;
    },
    cancel() {
      queue = [];
    },
    tick(ms = 16) {
      time += ms;
      const run = queue;
      queue = [];
      run.forEach((cb) => cb(time));
    },
    get pending() {
      return queue.length;
    },
  };
}

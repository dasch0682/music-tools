import { createStubAudio, type AudioCoreApi, type MicResult } from '../../core/audio';
import { RATE } from './signals.test-helpers';

/**
 * Audio core whose "microphone" plays `signal()` (no real devices in CI). Built on the stub
 * (stop callbacks, unlock) with a fake context: source → analyser that returns the signal.
 */
export interface FakeAudio extends AudioCoreApi {
  micRequests: number;
  micReleases: number;
  /** Oscillators created on the fake context (Play mode, T17). */
  oscillators: FakeOscillator[];
}

/** Records what the Play mode does with an oscillator. */
export interface FakeOscillator {
  type: string;
  /** Last frequency set, Hz. */
  frequency: number;
  startedAt: number | null;
  stoppedAt: number | null;
  connected: boolean;
}

const param = (onSet: (v: number) => void = () => undefined) => ({
  value: 0,
  setValueAtTime(v: number) {
    this.value = v;
    onSet(v);
  },
  linearRampToValueAtTime(v: number) {
    this.value = v;
  },
  cancelScheduledValues: () => undefined,
});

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
    currentTime: 1,
    destination: {},
    createGain: () => ({ gain: param(), connect: () => undefined, disconnect: () => undefined }),
    createOscillator: () => {
      const rec: FakeOscillator = {
        type: 'sine',
        frequency: 440,
        startedAt: null,
        stoppedAt: null,
        connected: false,
      };
      fake.oscillators.push(rec);
      return {
        set type(v: string) {
          rec.type = v;
        },
        frequency: param((v) => (rec.frequency = v)),
        connect: () => (rec.connected = true),
        disconnect: () => (rec.connected = false),
        start: (t: number) => (rec.startedAt = t),
        stop: (t: number) => (rec.stoppedAt = t),
        onended: null,
      };
    },
  } as unknown as AudioContext;
  const fake: FakeAudio = Object.assign(Object.create(stub) as AudioCoreApi, {
    micRequests: 0,
    micReleases: 0,
    oscillators: [],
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

import { createStubAudio, type AudioCoreApi } from '../../core/audio';

/** One automation call on a fake `AudioParam`. */
export interface ParamEvent {
  kind: 'set' | 'ramp' | 'cancel';
  value: number;
  time: number;
}

export interface FakeParam {
  value: number;
  events: ParamEvent[];
  setValueAtTime(v: number, t: number): void;
  linearRampToValueAtTime(v: number, t: number): void;
  cancelScheduledValues(t: number): void;
}

export interface FakeOsc {
  type: string;
  periodic: { real: Float32Array; imag: Float32Array } | null;
  frequency: FakeParam;
  startedAt: number | null;
  stoppedAt: number | null;
  /** Node it feeds. */
  out: unknown;
  onended: (() => void) | null;
}

export interface FakeGain {
  gain: FakeParam;
  out: unknown;
  disconnected: boolean;
}

export interface FakeFilter {
  type: string;
  frequency: FakeParam;
  Q: FakeParam;
  out: unknown;
}

/** Audio core with a fake context that records nodes and automation (no real devices). */
export interface DroneAudio extends AudioCoreApi {
  time: number;
  oscillators: FakeOsc[];
  gains: FakeGain[];
  filters: FakeFilter[];
  readonly destination: object;
}

const param = (initial = 0): FakeParam => ({
  value: initial,
  events: [],
  setValueAtTime(v, t) {
    this.value = v;
    this.events.push({ kind: 'set', value: v, time: t });
  },
  linearRampToValueAtTime(v, t) {
    this.value = v;
    this.events.push({ kind: 'ramp', value: v, time: t });
  },
  cancelScheduledValues(t) {
    this.events.push({ kind: 'cancel', value: this.value, time: t });
  },
});

export function droneAudio(available = true): DroneAudio {
  const stub = createStubAudio();
  const destination = { name: 'destination' };
  const fake = Object.create(stub) as DroneAudio;
  const connect =
    (node: { out: unknown }) =>
    (target: unknown): void => {
      node.out = target;
    };
  const context = {
    get currentTime() {
      return fake.time;
    },
    destination,
    createGain: () => {
      const g: FakeGain = { gain: param(1), out: null, disconnected: false };
      fake.gains.push(g);
      return Object.assign(g, {
        connect: connect(g),
        disconnect: () => (g.disconnected = true),
      });
    },
    createBiquadFilter: () => {
      const f: FakeFilter = { type: 'lowpass', frequency: param(350), Q: param(1), out: null };
      fake.filters.push(f);
      return Object.assign(f, { connect: connect(f), disconnect: () => undefined });
    },
    createPeriodicWave: (real: Float32Array, imag: Float32Array) => ({ real, imag }),
    createOscillator: () => {
      const o: FakeOsc = {
        type: 'sine',
        periodic: null,
        frequency: param(440),
        startedAt: null,
        stoppedAt: null,
        out: null,
        onended: null,
      };
      fake.oscillators.push(o);
      return Object.assign(o, {
        connect: connect(o),
        disconnect: () => undefined,
        setPeriodicWave: (w: { real: Float32Array; imag: Float32Array }) => {
          o.periodic = w;
          o.type = 'custom';
        },
        start: (t: number) => (o.startedAt = t),
        stop: (t: number) => (o.stoppedAt = t),
      });
    },
  } as unknown as AudioContext;
  return Object.assign(fake, {
    time: 1,
    oscillators: [],
    gains: [],
    filters: [],
    destination,
    get context() {
      return available ? context : null;
    },
  });
}

/** The gain node feeding the speakers (the drone's master gain), if any. */
export const masterOf = (audio: DroneAudio): FakeGain | undefined =>
  audio.gains.find((g) => g.out === audio.destination);

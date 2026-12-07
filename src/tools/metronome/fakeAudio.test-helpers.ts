import { createStubAudio, type AudioCoreApi } from '../../core/audio';

/** A click oscillator created on the fake context. */
export interface FakeClick {
  hz: number;
  /** Oscillator waveform. */
  wave: string;
  startedAt: number | null;
  stoppedAt: number | null;
  /** Peak gain set by the envelope. */
  peak: number;
}

/**
 * Audio core with a manual clock (no real devices, no timers): `advance(s)` moves the audio
 * clock and runs the look-ahead loop and due `atTime` callbacks, like the real engine would.
 */
export interface ManualAudio extends AudioCoreApi {
  clicks: FakeClick[];
  advance(seconds: number, step?: number): void;
  readonly loops: number;
}

export function manualAudio(): ManualAudio {
  const stub = createStubAudio();
  let time = 0;
  const fills = new Set<(until: number) => void>();
  let visuals: { time: number; cb: (t: number) => void }[] = [];
  const clicks: FakeClick[] = [];
  const context = {
    get currentTime() {
      return time;
    },
    destination: {},
    createGain: () => {
      let rec: FakeClick | undefined;
      return {
        gain: {
          setValueAtTime: () => undefined,
          linearRampToValueAtTime: (v: number) => {
            if (rec) rec.peak = Math.max(rec.peak, v);
            else pendingPeak = Math.max(pendingPeak, v);
          },
          exponentialRampToValueAtTime: () => undefined,
        },
        connect: () => undefined,
        disconnect: () => undefined,
        bind(r: FakeClick) {
          rec = r;
        },
      };
    },
    createOscillator: () => {
      const rec: FakeClick = { hz: 0, wave: 'sine', startedAt: null, stoppedAt: null, peak: 0 };
      clicks.push(rec);
      return {
        set type(v: string) {
          rec.wave = v;
        },
        frequency: {
          set value(v: number) {
            rec.hz = v;
          },
        },
        connect: (gain: { bind(r: FakeClick): void }) => {
          gain.bind(rec);
          rec.peak = pendingPeak;
          pendingPeak = 0;
        },
        disconnect: () => undefined,
        start: (t: number) => (rec.startedAt = t),
        stop: (t?: number) => {
          if (rec.stoppedAt === null || t === undefined) rec.stoppedAt = t ?? time;
        },
        onended: null,
      };
    },
  } as unknown as AudioContext;
  let pendingPeak = 0;
  const fake = Object.assign(Object.create(stub) as AudioCoreApi, {
    clicks,
    context,
    now: () => time,
    lookahead(fill: (until: number) => void) {
      fills.add(fill);
      fill(time + 0.1);
      return () => void fills.delete(fill);
    },
    atTime(t: number, cb: (t: number) => void) {
      const v = { time: t, cb };
      visuals.push(v);
      return () => void (visuals = visuals.filter((x) => x !== v));
    },
    advance(seconds: number, step = 0.025) {
      const end = time + seconds;
      while (time < end - 1e-9) {
        time = Math.min(end, time + step);
        const due = visuals.filter((v) => v.time <= time);
        visuals = visuals.filter((v) => v.time > time);
        due.forEach((v) => v.cb(v.time));
        fills.forEach((f) => f(time + 0.1));
      }
    },
    get loops() {
      return fills.size;
    },
  }) as ManualAudio;
  return fake;
}

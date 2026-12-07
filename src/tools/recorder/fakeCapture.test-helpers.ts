import type { CaptureEnv, RecorderLike } from './capture';

/**
 * A fake `MediaRecorder` for tests: `emit(bytes)` delivers a slice of that size; `stop()` ends
 * the recording like the browser does (last slice, then `onstop`).
 */
export class FakeRecorder implements RecorderLike {
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  timeslice: number | undefined;
  constructor(
    readonly mimeType: string,
    readonly options: { mimeType?: string; audioBitsPerSecond: number },
  ) {}
  start(timeslice?: number) {
    this.timeslice = timeslice;
    this.state = 'recording';
  }
  emit(bytes: number) {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)], { type: this.mimeType }) });
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    // Like browsers: the stop event comes after the current task.
    queueMicrotask(() => this.onstop?.());
  }
}

export interface FakeCaptureEnv extends CaptureEnv {
  recorders: FakeRecorder[];
  last(): FakeRecorder;
  clock: { now: number };
}

export function fakeCaptureEnv(supported: readonly string[] = ['audio/webm;codecs=opus']) {
  const recorders: FakeRecorder[] = [];
  const clock = { now: 1_000_000 };
  const env: FakeCaptureEnv = {
    recorders,
    clock,
    last: () => {
      const r = recorders.at(-1);
      if (!r) throw new Error('no recorder');
      return r;
    },
    isTypeSupported: (type) => supported.includes(type),
    create: (_stream, options) => {
      const r = new FakeRecorder(options.mimeType ?? 'audio/webm', options);
      recorders.push(r);
      return r;
    },
    now: () => clock.now,
  };
  return env;
}

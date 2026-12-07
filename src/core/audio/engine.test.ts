import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAudioCore,
  micErrorReason,
  resumeOnGesture,
  toAudioState,
  type AudioEnvironment,
} from './engine';

afterEach(() => vi.useRealTimers());

/** Minimal fake AudioContext: state, clock, latency and `statechange` events. */
class FakeContext extends EventTarget {
  state: string = 'suspended';
  currentTime = 0;
  baseLatency = 0.005;
  outputLatency: number | undefined = 0.02;
  resumeFails = false;
  resume = vi.fn(async () => {
    if (this.resumeFails) throw new Error('no gesture');
    this.setState('running');
  });
  setState(s: string) {
    this.state = s;
    this.dispatchEvent(new Event('statechange'));
  }
}

function fakeStream() {
  const track = { stop: vi.fn() };
  return { active: true, getTracks: () => [track], track } as unknown as MediaStream & {
    track: { stop: ReturnType<typeof vi.fn> };
  };
}

function setup(overrides: Partial<AudioEnvironment> = {}) {
  const contexts: FakeContext[] = [];
  const getUserMedia = vi.fn(async () => fakeStream());
  const env: AudioEnvironment = {
    createContext: () => {
      const c = new FakeContext();
      contexts.push(c);
      return c as unknown as AudioContext;
    },
    mediaDevices: { getUserMedia } as unknown as MediaDevices,
    ...overrides,
  };
  return { audio: createAudioCore(env), contexts, getUserMedia };
}

describe('AudioContext lifecycle and unlock', () => {
  it('stays locked with no context until unlock, then runs', async () => {
    const { audio, contexts } = setup();
    expect(audio.state).toBe('locked');
    expect(audio.context).toBeNull();
    const states: string[] = [];
    audio.onStateChange((s) => states.push(s));
    expect(await audio.unlock()).toBe('running');
    expect(contexts).toHaveLength(1);
    expect(audio.context).toBe(contexts[0]);
    expect(states).toEqual(['running']);
  });

  it('reuses one context and follows browser suspend/resume', async () => {
    const { audio, contexts } = setup();
    await audio.unlock();
    const states: string[] = [];
    audio.onStateChange((s) => states.push(s));
    contexts[0]?.setState('interrupted');
    expect(audio.state).toBe('suspended');
    await audio.unlock();
    expect(contexts).toHaveLength(1);
    expect(states).toEqual(['suspended', 'running']);
  });

  it('creates a new context after the old one was closed', async () => {
    const { audio, contexts } = setup();
    await audio.unlock();
    contexts[0]?.setState('closed');
    expect(audio.state).toBe('closed');
    expect(await audio.unlock()).toBe('running');
    expect(contexts).toHaveLength(2);
    // Events from the old context are ignored.
    contexts[0]?.setState('suspended');
    expect(audio.state).toBe('running');
  });

  it('stays suspended when the browser refuses to resume (no gesture)', async () => {
    const ctx = new FakeContext();
    ctx.resumeFails = true;
    const audio = createAudioCore({
      createContext: () => ctx as unknown as AudioContext,
      mediaDevices: null,
    });
    expect(await audio.unlock()).toBe('suspended');
  });

  it('is unavailable without Web Audio or when the context cannot be made', async () => {
    const none = createAudioCore({ createContext: null, mediaDevices: null });
    expect(none.state).toBe('unavailable');
    expect(await none.unlock()).toBe('unavailable');
    const throwing = createAudioCore({
      createContext: () => {
        throw new Error('nope');
      },
      mediaDevices: null,
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await throwing.unlock()).toBe('unavailable');
  });

  it('maps context states', () => {
    expect(toAudioState('running')).toBe('running');
    expect(toAudioState('suspended')).toBe('suspended');
    expect(toAudioState('interrupted')).toBe('suspended');
    expect(toAudioState('closed')).toBe('closed');
  });

  it('resumes a suspended context on a user gesture, but never creates one', async () => {
    const { audio, contexts } = setup();
    const target = new EventTarget();
    const dispose = resumeOnGesture(audio, target);
    target.dispatchEvent(new Event('pointerdown'));
    expect(contexts).toHaveLength(0);
    await audio.unlock();
    contexts[0]?.setState('suspended');
    target.dispatchEvent(new Event('keydown'));
    await Promise.resolve();
    expect(contexts[0]?.resume).toHaveBeenCalledTimes(2);
    expect(audio.state).toBe('running');
    dispose();
    contexts[0]?.setState('suspended');
    target.dispatchEvent(new Event('pointerdown'));
    expect(contexts[0]?.resume).toHaveBeenCalledTimes(2);
  });
});

describe('microphone', () => {
  it('asks without voice processing by default, and with it on request', async () => {
    const { audio, getUserMedia } = setup();
    const r = await audio.requestMic();
    expect(r.ok).toBe(true);
    expect(getUserMedia).toHaveBeenLastCalledWith({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    await audio.requestMic({ processing: true });
    expect(getUserMedia).toHaveBeenLastCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  });

  it('reuses the open stream and stops the old one when the options change', async () => {
    const { audio, getUserMedia } = setup();
    const a = await audio.requestMic();
    const b = await audio.requestMic();
    expect(getUserMedia).toHaveBeenCalledOnce();
    if (!a.ok || !b.ok) throw new Error('expected a stream');
    expect(b.stream).toBe(a.stream);
    const first = a.stream as ReturnType<typeof fakeStream>;
    const c = await audio.requestMic({ processing: true });
    expect(first.track.stop).toHaveBeenCalledOnce();
    if (!c.ok) throw new Error('expected a stream');
    audio.releaseMic();
    expect((c.stream as ReturnType<typeof fakeStream>).track.stop).toHaveBeenCalledOnce();
    audio.releaseMic();
  });

  it('reports denied, unavailable and other errors without throwing', async () => {
    const fail = (name: string) =>
      setup({
        mediaDevices: {
          getUserMedia: () => Promise.reject(new DOMException('x', name)),
        } as unknown as MediaDevices,
      }).audio.requestMic();
    expect(await fail('NotAllowedError')).toEqual({ ok: false, reason: 'denied' });
    expect(await fail('NotFoundError')).toEqual({ ok: false, reason: 'unavailable' });
    expect(await fail('AbortError')).toEqual({ ok: false, reason: 'error' });
    const noApi = setup({ mediaDevices: null }).audio;
    expect(await noApi.requestMic()).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('maps getUserMedia error names', () => {
    expect(micErrorReason(new DOMException('', 'SecurityError'))).toBe('denied');
    expect(micErrorReason(new DOMException('', 'OverconstrainedError'))).toBe('unavailable');
    expect(micErrorReason(new DOMException('', 'NotReadableError'))).toBe('unavailable');
    expect(micErrorReason('weird')).toBe('error');
  });
});

describe('stop on leave', () => {
  it('stops only the left tool, keeps going when one stop throws', () => {
    const { audio } = setup();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = vi.fn(() => {
      throw new Error('boom');
    });
    const tuner = vi.fn();
    const drone = vi.fn();
    audio.onStop('tuner', bad);
    audio.onStop('tuner', tuner);
    const off = audio.onStop('drone', drone);
    audio.stop('tuner');
    expect(bad).toHaveBeenCalledOnce();
    expect(tuner).toHaveBeenCalledOnce();
    expect(drone).not.toHaveBeenCalled();
    audio.stopAll();
    expect(drone).toHaveBeenCalledOnce();
    off();
    audio.stopAll();
    expect(drone).toHaveBeenCalledOnce();
    audio.stop('unknown');
  });
});

describe('clock, scheduling and latency', () => {
  it('uses the context clock for now(), lookahead and atTime', async () => {
    vi.useFakeTimers();
    const { audio, contexts } = setup();
    expect(audio.now()).toBe(0);
    await audio.unlock();
    const ctx = contexts[0];
    if (!ctx) throw new Error('no context');
    ctx.currentTime = 10;
    const untils: number[] = [];
    const cancel = audio.lookahead((u) => untils.push(u));
    expect(untils).toEqual([10.1]);
    ctx.currentTime = 10.05;
    vi.advanceTimersByTime(25);
    expect(untils[1]).toBeCloseTo(10.15);
    cancel();
    vi.advanceTimersByTime(100);
    expect(untils).toHaveLength(2);

    const fn = vi.fn();
    audio.atTime(10.55, fn);
    vi.advanceTimersByTime(499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(fn).toHaveBeenCalledWith(10.55);
  });

  it('estimates output latency as output + base latency, or null when not reported', async () => {
    const { audio, contexts } = setup();
    expect(audio.outputLatency()).toBeNull();
    await audio.unlock();
    expect(audio.outputLatency()).toBeCloseTo(0.025);
    const ctx = contexts[0];
    if (!ctx) throw new Error('no context');
    ctx.outputLatency = undefined;
    expect(audio.outputLatency()).toBeNull();
  });
});

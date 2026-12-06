import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStubAudio } from './stub';

afterEach(() => vi.useRealTimers());

describe('stub audio', () => {
  it('unlocks, reports state changes and unknown latency, has no mic', async () => {
    const a = createStubAudio();
    expect(a.state).toBe('locked');
    const states: string[] = [];
    a.onStateChange((s) => states.push(s));
    expect(await a.unlock()).toBe('running');
    expect(states).toEqual(['running']);
    expect(a.outputLatency()).toBeNull();
    expect(await a.requestMic({ processing: false })).toEqual({
      ok: false,
      reason: 'unavailable',
    });
  });

  it('stops sources per owner, or all of them', () => {
    const a = createStubAudio();
    const tuner = vi.fn();
    const drone = vi.fn();
    a.onStop('tuner', tuner);
    a.onStop('drone', drone);
    a.stop('tuner');
    expect(tuner).toHaveBeenCalledOnce();
    expect(drone).not.toHaveBeenCalled();
    a.stopAll();
    expect(tuner).toHaveBeenCalledTimes(2);
    expect(drone).toHaveBeenCalledOnce();
  });

  it('runs a look-ahead loop until cancelled', () => {
    vi.useFakeTimers();
    const a = createStubAudio();
    const untils: number[] = [];
    const cancel = a.lookahead((until) => untils.push(until), { lookahead: 0.2, interval: 10 });
    vi.advanceTimersByTime(30);
    cancel();
    vi.advanceTimersByTime(100);
    expect(untils).toHaveLength(4);
    expect((untils[0] ?? Infinity) - a.now()).toBeLessThanOrEqual(0.2);
  });

  it('runs and cancels atTime callbacks', () => {
    vi.useFakeTimers();
    const a = createStubAudio();
    const fn = vi.fn();
    a.atTime(a.now() + 1, fn);
    const cancelled = vi.fn();
    a.atTime(a.now() + 1, cancelled)();
    vi.advanceTimersByTime(1100);
    expect(fn).toHaveBeenCalledOnce();
    expect(cancelled).not.toHaveBeenCalled();
  });
});

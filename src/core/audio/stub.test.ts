import { describe, expect, it, vi } from 'vitest';
import { createStubAudio } from './stub';

describe('stub audio', () => {
  it('unlocks, stops registered sources and reports unknown latency', async () => {
    const a = createStubAudio();
    expect(a.state).toBe('locked');
    expect(await a.unlock()).toBe('running');
    const stop = vi.fn();
    a.onStop(stop);
    a.stopAll();
    expect(stop).toHaveBeenCalledOnce();
    expect(a.outputLatency()).toBeNull();
    expect(await a.requestMic()).toEqual({ ok: false, reason: 'unavailable' });
  });

  it('schedules and cancels callbacks', () => {
    vi.useFakeTimers();
    const a = createStubAudio();
    const fn = vi.fn();
    a.scheduleAt(a.now() + 1, fn);
    const cancelled = vi.fn();
    a.scheduleAt(a.now() + 1, cancelled)();
    vi.advanceTimersByTime(1100);
    expect(fn).toHaveBeenCalledOnce();
    expect(cancelled).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

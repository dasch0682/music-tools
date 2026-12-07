import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLookahead, pulseTimes } from './lookahead';

afterEach(() => vi.useRealTimers());

describe('createLookahead', () => {
  it('fills at once and on each tick, with windows that never go backwards', () => {
    vi.useFakeTimers();
    let clock = 5;
    const untils: number[] = [];
    const cancel = createLookahead(
      () => clock,
      (u) => untils.push(u),
      0.1,
      25,
    );
    expect(untils).toEqual([5.1]);
    clock = 4; // a clock glitch must not shrink the window
    vi.advanceTimersByTime(25);
    expect(untils[1]).toBe(5.1);
    clock = 5.2;
    vi.advanceTimersByTime(25);
    expect(untils[2]).toBeCloseTo(5.3);
    cancel();
    vi.advanceTimersByTime(100);
    expect(untils).toHaveLength(3);
  });
});

describe('pulseTimes', () => {
  it('lists pulses in [from, until) and joins windows without gaps or doubles', () => {
    expect(pulseTimes(1, 0.5, 0, 2.5)).toEqual([1, 1.5, 2]);
    const a = pulseTimes(0, 0.25, 0, 0.6);
    const b = pulseTimes(0, 0.25, 0.6, 1.1);
    expect([...a, ...b]).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it('computes each time from the start, so long runs do not drift', () => {
    const period = 60 / 137; // 137 bpm
    const times = pulseTimes(0, period, 999 * period - 0.001, 999 * period + 0.001);
    expect(times).toEqual([999 * period]);
  });

  it('returns nothing for empty windows or a bad period', () => {
    expect(pulseTimes(0, 0, 0, 1)).toEqual([]);
    expect(pulseTimes(0, 1, 2, 2)).toEqual([]);
    expect(pulseTimes(0, -1, 0, 5)).toEqual([]);
  });
});

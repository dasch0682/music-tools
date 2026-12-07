import { describe, expect, it } from 'vitest';
import { createBeatClock, type Click } from './clock';

const plan = { tempo: 120, beats: 4, accents: [], countInBars: 0 };

/** Pull clicks in small look-ahead windows, the way the scheduler does. */
function run(clock: ReturnType<typeof createBeatClock>, from: number, to: number, step = 0.025) {
  const out: Click[] = [];
  for (let t = from; t <= to + 1e-9; t += step) out.push(...clock.clicks(t));
  return out;
}

describe('beat clock', () => {
  it('hands out each click once, on exact beat times', () => {
    const clock = createBeatClock(1, plan);
    const clicks = run(clock, 1, 3.1);
    expect(clicks.map((c) => c.time)).toEqual([1, 1.5, 2, 2.5, 3]);
    expect(clicks.map((c) => c.beat)).toEqual([0, 1, 2, 3, 0]);
    expect(clicks.map((c) => c.bar)).toEqual([0, 0, 0, 0, 1]);
    expect(clicks.map((c) => c.accent)).toEqual(['loud', 'normal', 'normal', 'normal', 'loud']);
  });

  it('does not drift over a long run with irregular windows', () => {
    const tempo = 137; // period not exact in binary
    const clock = createBeatClock(0.1, { ...plan, tempo });
    const clicks: Click[] = [];
    let t = 0;
    let i = 0;
    while (t < 3600) {
      t += [0.013, 0.031, 0.027, 0.09][i++ % 4] ?? 0.025;
      clicks.push(...clock.clicks(t));
    }
    const period = 60 / tempo;
    clicks.forEach((c, k) => expect(c.time).toBeCloseTo(0.1 + k * period, 9));
    expect(clicks.length).toBe(Math.ceil((t - 0.1) / period));
  });

  it('tempo changes take effect at the next beat, without a gap or a jump', () => {
    const clock = createBeatClock(0, plan);
    expect(clock.clicks(0.6).map((c) => c.time)).toEqual([0, 0.5]);
    clock.setTempo(60);
    expect(clock.clicks(3.1).map((c) => c.time)).toEqual([1, 2, 3]);
  });

  it('plays odd meters with their accents', () => {
    const clock = createBeatClock(0, {
      tempo: 60,
      beats: 7,
      accents: ['loud', 'off', 'soft', 'normal', 'off', 'soft', 'normal'],
      countInBars: 0,
    });
    const clicks = clock.clicks(8.5);
    expect(clicks.map((c) => c.accent)).toEqual([
      'loud',
      'off',
      'soft',
      'normal',
      'off',
      'soft',
      'normal',
      'loud',
      'off',
    ]);
    expect(clicks.map((c) => c.bar)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 1]);
  });

  it('accent changes apply to the next clicks; a meter change starts a new bar', () => {
    const clock = createBeatClock(0, { ...plan, tempo: 60 });
    clock.clicks(1.5); // beats 0, 1
    clock.setAccents(['loud', 'normal', 'off', 'soft']);
    expect(clock.clicks(4.5).map((c) => c.accent)).toEqual(['off', 'soft', 'loud']);
    clock.setMeter(3, []);
    const next = clock.clicks(7.5);
    expect(next.map((c) => [c.beat, c.bar])).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
  });

  it('count-in plays whole bars first (first beat loud), then bar 0 starts', () => {
    const clock = createBeatClock(0, {
      tempo: 60,
      beats: 3,
      accents: ['off', 'off', 'off'],
      countInBars: 2,
    });
    const clicks = clock.clicks(8.5);
    expect(clicks.filter((c) => c.countIn).map((c) => c.accent)).toEqual([
      'loud',
      'normal',
      'normal',
      'loud',
      'normal',
      'normal',
    ]);
    expect(clicks.slice(6).map((c) => [c.countIn, c.bar, c.beat, c.accent])).toEqual([
      [false, 0, 0, 'off'],
      [false, 0, 1, 'off'],
      [false, 0, 2, 'off'],
    ]);
  });

  it('a meter change during the count-in ends it', () => {
    const clock = createBeatClock(0, { ...plan, tempo: 60, countInBars: 1 });
    clock.clicks(1.5);
    clock.setMeter(2, []);
    const next = clock.clicks(3.5);
    expect(next.map((c) => [c.countIn, c.bar, c.beat])).toEqual([
      [false, 0, 0],
      [false, 0, 1],
    ]);
  });
});

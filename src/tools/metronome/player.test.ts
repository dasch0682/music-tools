import { describe, expect, it } from 'vitest';
import { createStubAudio } from '../../core/audio';
import type { Click } from './clock';
import { CLICK_SOUNDS, START_DELAY, createMetronome } from './player';
import { manualAudio } from './fakeAudio.test-helpers';

const plan = { tempo: 120, beats: 4, accents: [], countInBars: 0 };

describe('metronome player', () => {
  it('schedules clicks ahead with AudioNode.start(time) on exact beat times', async () => {
    const audio = manualAudio();
    const m = createMetronome(audio);
    expect(await m.start(plan)).toBe('ok');
    audio.advance(2.05);
    const starts = audio.clicks.map((c) => c.startedAt);
    expect(starts).toEqual([0, 0.5, 1, 1.5, 2].map((t) => t + START_DELAY));
    // Look-ahead: the click at 2.1 s is scheduled before the clock reaches it.
    expect(starts[starts.length - 1]).toBeGreaterThan(audio.now());
  });

  it('plays the accents: loud higher and louder, soft quieter, off silent', async () => {
    const audio = manualAudio();
    const m = createMetronome(audio);
    await m.start({ ...plan, tempo: 60, accents: ['loud', 'normal', 'soft', 'off'] });
    audio.advance(3.5);
    expect(audio.clicks.map((c) => [c.hz, c.peak])).toEqual([
      [CLICK_SOUNDS.loud.hz, CLICK_SOUNDS.loud.gain],
      [CLICK_SOUNDS.normal.hz, CLICK_SOUNDS.normal.gain],
      [CLICK_SOUNDS.soft.hz, CLICK_SOUNDS.soft.gain],
    ]);
  });

  it('reports each click (count-in first) near its time for visuals', async () => {
    const audio = manualAudio();
    const seen: Click[] = [];
    const m = createMetronome(audio, (c) => seen.push(c));
    await m.start({ ...plan, tempo: 60, beats: 2, countInBars: 1 });
    audio.advance(3.2);
    expect(seen.map((c) => c.countIn)).toEqual([true, true, false, false]);
  });

  it('tempo changes while running apply at the next beat', async () => {
    const audio = manualAudio();
    const m = createMetronome(audio);
    await m.start({ ...plan, tempo: 60 });
    audio.advance(0.5); // first click (0.1) and the look-ahead window
    m.setTempo(120);
    audio.advance(1.6);
    const starts = audio.clicks.map((c) => c.startedAt);
    expect(starts).toEqual([0.1, 1.1, 1.6, 2.1]);
  });

  it('stop ends the loop, silences scheduled clicks and cancels visuals', async () => {
    const audio = manualAudio();
    const seen: Click[] = [];
    const m = createMetronome(audio, (c) => seen.push(c));
    await m.start(plan);
    audio.advance(0.05);
    expect(m.playing).toBe(true);
    m.stop();
    expect(m.playing).toBe(false);
    expect(audio.loops).toBe(0);
    expect(audio.clicks.every((c) => c.stoppedAt !== null)).toBe(true);
    const count = audio.clicks.length;
    audio.advance(2);
    expect(audio.clicks.length).toBe(count);
    expect(seen).toEqual([]);
  });

  it('returns unavailable without an audio context', async () => {
    const m = createMetronome(createStubAudio());
    expect(await m.start(plan)).toBe('unavailable');
    expect(m.playing).toBe(false);
  });
});

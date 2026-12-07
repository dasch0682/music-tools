import { describe, expect, it } from 'vitest';
import { createStubAudio } from '../../core/audio';
import type { Click } from './clock';
import { CLICK_SOUNDS, LEVEL_GAIN, START_DELAY, SOUNDS, createMetronome } from './player';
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
    const beep = CLICK_SOUNDS.beep;
    expect(audio.clicks.map((c) => [c.wave, c.hz, c.peak])).toEqual([
      ['sine', beep.hz.loud, LEVEL_GAIN.loud],
      ['sine', beep.hz.normal, LEVEL_GAIN.normal],
      ['sine', beep.hz.soft, LEVEL_GAIN.soft],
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

  it('plays subdivision clicks between the beats, quieter and lower', async () => {
    const audio = manualAudio();
    const m = createMetronome(audio);
    await m.start({ ...plan, tempo: 60, accents: ['loud', 'off'], subdivision: 'triplets' });
    audio.advance(1.9);
    const beep = CLICK_SOUNDS.beep;
    expect(audio.clicks.map((c) => [c.hz, c.peak])).toEqual([
      [beep.hz.loud, LEVEL_GAIN.loud],
      [beep.hz.sub, LEVEL_GAIN.sub],
      [beep.hz.sub, LEVEL_GAIN.sub],
      // Beat 2 is off; its subdivisions still play.
      [beep.hz.sub, LEVEL_GAIN.sub],
      [beep.hz.sub, LEVEL_GAIN.sub],
    ]);
    audio.clicks.slice(0, 3).forEach((c, k) => expect(c.startedAt).toBeCloseTo(0.1 + k / 3, 9));
    // Swing and subdivision changes while running.
    m.setSubdivision('eighths', 75);
    audio.advance(1);
    const last = audio.clicks.slice(-2).map((c) => c.startedAt);
    expect(last).toEqual([2.1, 2.85]);
  });

  it('click sound choice: each sound has its own waveform and pitches', async () => {
    for (const sound of SOUNDS) {
      const audio = manualAudio();
      const m = createMetronome(audio);
      await m.start({ ...plan, sound });
      audio.advance(0.05);
      const shape = CLICK_SOUNDS[sound];
      expect(audio.clicks[0]).toMatchObject({
        wave: shape.wave,
        hz: shape.hz.loud,
        peak: LEVEL_GAIN.loud * shape.scale,
      });
      expect(audio.clicks[0]?.stoppedAt).toBeCloseTo(START_DELAY + shape.seconds, 9);
    }
    expect(new Set(SOUNDS.map((s) => CLICK_SOUNDS[s].wave)).size).toBe(SOUNDS.length);
  });

  it('changes the sound of the next clicks while running', async () => {
    const audio = manualAudio();
    const m = createMetronome(audio);
    await m.start(plan);
    audio.advance(0.05);
    m.setSound('tick');
    audio.advance(0.5);
    expect(audio.clicks.map((c) => c.wave)).toEqual(['sine', 'square']);
  });

  it('silent mode plays no sound but still reports every click for visuals', async () => {
    const audio = manualAudio();
    const seen: Click[] = [];
    const m = createMetronome(audio, (c) => seen.push(c));
    await m.start({ ...plan, tempo: 60, silent: true, subdivision: 'eighths' });
    audio.advance(1.5);
    expect(audio.clicks).toEqual([]);
    expect(seen.map((c) => [c.beat, c.sub])).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
    ]);
    m.setSilent(false);
    audio.advance(0.5);
    expect(audio.clicks).toHaveLength(1);
  });
});

import { describe, expect, it } from 'vitest';
import { createStubAudio } from '../../core/audio';
import { midiToFrequency } from '../../core/music';
import { fakeAudio } from './fakeAudio.test-helpers';
import {
  FADE_SECONDS,
  PLAY_OCTAVES,
  TONE_WAVE,
  createTonePlayer,
  playFrequency,
  writtenMidi,
} from './player';
import { tone } from './signals.test-helpers';

const silence = () => tone(0);

describe('playFrequency', () => {
  it('maps note and octave to MIDI (C4 = 60, A4 = 69)', () => {
    expect(writtenMidi(0, 4)).toBe(60);
    expect(writtenMidi(9, 4)).toBe(69);
    expect(writtenMidi(4, 2)).toBe(40);
  });

  it('sounds A4 at the A4 reference', () => {
    expect(playFrequency(9, 4, 'concert', 440)).toBeCloseTo(440, 6);
    expect(playFrequency(9, 4, 'concert', 415)).toBeCloseTo(415, 6);
    expect(playFrequency(9, 3, 'concert', 440)).toBeCloseTo(220, 6);
    expect(playFrequency(0, 4, 'concert', 440)).toBeCloseTo(midiToFrequency(60, 440), 6);
  });

  it('treats the picked note as written in the transposition', () => {
    // Written C4 for a B♭ instrument sounds concert B♭3 (MIDI 58).
    expect(playFrequency(0, 4, 'Bb', 440)).toBeCloseTo(midiToFrequency(58, 440), 6);
    // Written C4 for an F instrument sounds concert F3 (MIDI 53).
    expect(playFrequency(0, 4, 'F', 440)).toBeCloseTo(midiToFrequency(53, 440), 6);
  });

  it('offers octaves 1 to 7', () => {
    expect(PLAY_OCTAVES).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});

describe('createTonePlayer', () => {
  it('starts an oscillator at the target frequency on the audio clock, without the mic', async () => {
    const audio = fakeAudio(silence);
    const player = createTonePlayer(audio);
    expect(await player.start(440)).toBe('ok');
    expect(player.playing).toBe(true);
    const [osc] = audio.oscillators;
    expect(osc).toMatchObject({ frequency: 440, startedAt: 1, connected: true, type: TONE_WAVE });
    expect(audio.micRequests).toBe(0);
  });

  it('changes pitch while sounding and fades out on stop', async () => {
    const audio = fakeAudio(silence);
    const player = createTonePlayer(audio);
    await player.start(440);
    player.setFrequency(220);
    expect(audio.oscillators[0]?.frequency).toBe(220);
    player.stop();
    expect(player.playing).toBe(false);
    expect(audio.oscillators[0]?.stoppedAt).toBeCloseTo(1 + FADE_SECONDS, 6);
    player.stop(); // safe twice
    player.setFrequency(330); // no effect when silent
    expect(audio.oscillators[0]?.frequency).toBe(220);
  });

  it('restarting replaces the previous tone', async () => {
    const audio = fakeAudio(silence);
    const player = createTonePlayer(audio);
    await player.start(440);
    await player.start(330);
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators[0]?.stoppedAt).not.toBeNull();
    expect(audio.oscillators[1]?.stoppedAt).toBeNull();
  });

  it('reports unavailable audio', async () => {
    const player = createTonePlayer(createStubAudio());
    expect(await player.start(440)).toBe('unavailable');
    expect(player.playing).toBe(false);
  });
});

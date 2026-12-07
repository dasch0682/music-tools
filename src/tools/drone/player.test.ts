import { describe, expect, it } from 'vitest';
import {
  CHANGE_SECONDS,
  MAX_GAIN,
  MIN_FADE_SECONDS,
  createDronePlayer,
  fadeTime,
  volumeGain,
} from './player';
import { VOICES } from './voices';
import { droneAudio, masterOf } from './fakeAudio.test-helpers';

const opts = { frequency: 220, sound: 'sine' as const, volume: 100, fadeIn: 2 };

describe('volumeGain and fadeTime', () => {
  it('maps volume 0–100 to gain 0–MAX_GAIN, squared and clamped', () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(100)).toBeCloseTo(MAX_GAIN, 9);
    expect(volumeGain(50)).toBeCloseTo(MAX_GAIN / 4, 9);
    expect(volumeGain(150)).toBeCloseTo(MAX_GAIN, 9);
    expect(volumeGain(-5)).toBe(0);
    expect(volumeGain(Number.NaN)).toBe(0);
  });

  it('never fades faster than the anti-click minimum', () => {
    expect(fadeTime(0)).toBe(MIN_FADE_SECONDS);
    expect(fadeTime(1.5)).toBe(1.5);
    expect(fadeTime(Number.NaN)).toBe(MIN_FADE_SECONDS);
  });
});

describe('createDronePlayer', () => {
  it('starts the oscillator at the frequency on the audio clock and fades in to the volume', async () => {
    const audio = droneAudio();
    const player = createDronePlayer(audio);
    expect(await player.start({ ...opts, volume: 50 })).toBe('ok');
    expect(player.playing).toBe(true);
    const [osc] = audio.oscillators;
    expect(osc?.type).toBe('sine');
    expect(osc?.frequency.value).toBe(220);
    expect(osc?.startedAt).toBe(1);
    const master = masterOf(audio);
    expect(master?.gain.events).toEqual([
      { kind: 'set', value: 0, time: 1 },
      { kind: 'ramp', value: volumeGain(50), time: 3 },
    ]);
  });

  it('builds each sound type with its fundamental at the drone frequency', async () => {
    for (const sound of ['organ', 'strings', 'reed'] as const) {
      const audio = droneAudio();
      await createDronePlayer(audio).start({ ...opts, sound });
      const [osc] = audio.oscillators;
      expect(osc?.frequency.value).toBe(220);
      const voice = VOICES[sound];
      if (voice.partials) {
        expect(osc?.type).toBe('custom');
        expect(osc?.periodic?.imag[1]).toBeCloseTo(voice.partials[0] ?? 0, 6);
      } else {
        expect(osc?.type).toBe(voice.wave);
      }
      if (voice.lowpass) {
        expect(audio.filters[0]?.frequency.value).toBe(220 * voice.lowpass.harmonic);
        expect(osc?.out).toBe(audio.filters[0]);
      } else {
        expect(audio.filters).toHaveLength(0);
      }
    }
  });

  it('fades out over the given time on stop, then stops the oscillator', async () => {
    const audio = droneAudio();
    const player = createDronePlayer(audio);
    await player.start(opts);
    audio.time = 5;
    player.stop(3);
    expect(player.playing).toBe(false);
    const master = masterOf(audio);
    expect(master?.gain.events.at(-1)).toEqual({ kind: 'ramp', value: 0, time: 8 });
    expect(audio.oscillators[0]?.stoppedAt).toBe(8);
  });

  it('stops quickly (anti-click fade only) when no fade-out is given', async () => {
    const audio = droneAudio();
    const player = createDronePlayer(audio);
    await player.start(opts);
    player.stop();
    expect(audio.oscillators[0]?.stoppedAt).toBeCloseTo(1 + MIN_FADE_SECONDS, 9);
  });

  it('changes pitch, volume and sound while sounding', async () => {
    const audio = droneAudio();
    const player = createDronePlayer(audio);
    await player.start(opts);
    audio.time = 2;
    player.setFrequency(330);
    expect(audio.oscillators[0]?.frequency.value).toBe(330);
    player.setVolume(50);
    expect(masterOf(audio)?.gain.events.at(-1)).toEqual({
      kind: 'ramp',
      value: volumeGain(50),
      time: 2 + CHANGE_SECONDS,
    });
    player.setSound('strings');
    expect(audio.oscillators).toHaveLength(2);
    expect(audio.oscillators[0]?.stoppedAt).toBeCloseTo(2 + CHANGE_SECONDS, 9);
    const fresh = audio.oscillators[1];
    expect(fresh?.type).toBe('sawtooth');
    expect(fresh?.frequency.value).toBe(330);
    // The same sound again does nothing.
    player.setSound('strings');
    expect(audio.oscillators).toHaveLength(2);
  });

  it('does nothing when changed while silent', () => {
    const audio = droneAudio();
    const player = createDronePlayer(audio);
    player.setFrequency(100);
    player.setVolume(10);
    player.setSound('reed');
    player.stop(1);
    expect(audio.oscillators).toHaveLength(0);
  });

  it('reports unavailable audio', async () => {
    const player = createDronePlayer(droneAudio(false));
    expect(await player.start(opts)).toBe('unavailable');
    expect(player.playing).toBe(false);
  });
});

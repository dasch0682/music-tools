import type { AudioCoreApi } from '../../core/audio';
import { midiToFrequency, writtenToConcert, type Transposition } from '../../core/music';

/** Fade in / out time of the reference tone, seconds (avoids clicks). */
export const FADE_SECONDS = 0.02;
/** Output level of the reference tone (0–1). */
export const TONE_GAIN = 0.3;
/**
 * Waveform of the reference tone. A triangle wave has some overtones, so low notes remain
 * audible on small speakers better than a pure sine; its fundamental is the target note.
 */
export const TONE_WAVE: OscillatorType = 'triangle';

export type PlayStart = 'ok' | 'unavailable' | 'error';

export interface TonePlayer {
  readonly playing: boolean;
  /** Unlock audio and sound `frequency` (Hz) until stopped. Call from a user gesture. */
  start(frequency: number): Promise<PlayStart>;
  /** Change the pitch of the sounding tone (no effect when silent). */
  setFrequency(frequency: number): void;
  /** Fade out and stop. Safe to call at any time. */
  stop(): void;
}

/**
 * Reference tone of the Tuner's Play mode (T17): oscillator → gain → speakers, on the shared
 * audio core (T13). Sound starts and stops with `AudioNode.start/stop(time)` on the audio clock;
 * no timers. The microphone is never opened here.
 */
export function createTonePlayer(audio: AudioCoreApi): TonePlayer {
  let token = 0;
  let nodes: { osc: OscillatorNode; gain: GainNode; ctx: AudioContext } | undefined;

  const stop = () => {
    token++;
    if (!nodes) return;
    const { osc, gain, ctx } = nodes;
    nodes = undefined;
    const t = ctx.currentTime;
    try {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + FADE_SECONDS);
      osc.stop(t + FADE_SECONDS);
    } catch {
      // Already stopped or the context is closed: nothing left to silence.
    }
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
  };

  return {
    get playing() {
      return nodes !== undefined;
    },
    async start(frequency) {
      stop();
      const mine = ++token;
      const state = await audio.unlock();
      if (mine !== token) return 'ok';
      const ctx = audio.context;
      if (state !== 'running' || !ctx) return 'unavailable';
      try {
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = TONE_WAVE;
        osc.frequency.value = frequency;
        osc.frequency.setValueAtTime(frequency, t);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(TONE_GAIN, t + FADE_SECONDS);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        nodes = { osc, gain, ctx };
        return 'ok';
      } catch {
        return 'error';
      }
    },
    setFrequency(frequency) {
      if (!nodes) return;
      const t = nodes.ctx.currentTime;
      nodes.osc.frequency.cancelScheduledValues(t);
      nodes.osc.frequency.setValueAtTime(frequency, t);
    },
    stop,
  };
}

/** Octaves offered by the Play mode picker (scientific pitch notation, C4 = middle C). */
export const PLAY_OCTAVES: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
/** Default target: A4 (pitch class 9, octave 4). */
export const DEFAULT_PLAY_PITCH_CLASS = 9;
export const DEFAULT_PLAY_OCTAVE = 4;

/** Written MIDI note of a pitch class (0 = C … 11 = B) and octave. */
export function writtenMidi(pitchClass: number, octave: number): number {
  return (octave + 1) * 12 + pitchClass;
}

/**
 * Frequency in Hz to sound for a picked note. The picker shows written notes in the current
 * transposition (as the Listen mode does), so a B♭ player picking C hears concert B♭.
 */
export function playFrequency(
  pitchClass: number,
  octave: number,
  transposition: Transposition,
  a4: number,
): number {
  return midiToFrequency(writtenToConcert(writtenMidi(pitchClass, octave), transposition), a4);
}

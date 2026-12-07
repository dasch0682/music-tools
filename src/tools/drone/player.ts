import type { AudioCoreApi } from '../../core/audio';
import { VOICES, periodicCoefficients, type DroneSound } from './voices';

/** Shortest fade, seconds: even "no fade" ramps this fast so start and stop do not click. */
export const MIN_FADE_SECONDS = 0.02;
/** Ramp time for volume and sound changes while sounding, seconds. */
export const CHANGE_SECONDS = 0.05;
/** Output gain at volume 100. */
export const MAX_GAIN = 0.5;

/** Output gain for a volume 0–100 (squared, so the slider feels even; clamped). */
export function volumeGain(volume: number): number {
  const v = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 0)) / 100;
  return MAX_GAIN * v * v;
}

/** A fade time in seconds, never shorter than `MIN_FADE_SECONDS`. */
export const fadeTime = (seconds: number): number =>
  Math.max(MIN_FADE_SECONDS, Number.isFinite(seconds) ? seconds : 0);

export type DroneStart = 'ok' | 'unavailable' | 'error';

export interface DroneOptions {
  frequency: number;
  sound: DroneSound;
  /** 0–100. */
  volume: number;
  /** Fade-in time in seconds. */
  fadeIn: number;
}

export interface DronePlayer {
  readonly playing: boolean;
  /** Unlock audio and sound the drone until stopped. Call from a user gesture. */
  start(options: DroneOptions): Promise<DroneStart>;
  /** Change the pitch of the sounding drone (no effect when silent). */
  setFrequency(frequency: number): void;
  /** Change the volume (0–100) with a short ramp. */
  setVolume(volume: number): void;
  /** Switch the sound type with a short cross-fade (no effect when silent or unchanged). */
  setSound(sound: DroneSound): void;
  /** Fade out over `fadeOut` seconds (default: shortest fade) and stop. Safe at any time. */
  stop(fadeOut?: number): void;
}

interface VoiceNodes {
  osc: OscillatorNode;
  filter: BiquadFilterNode | undefined;
  level: GainNode;
  lowpass: number | undefined;
}

/**
 * Drone player (T20): oscillator (→ low-pass) → voice level → master gain → speakers, on the
 * shared audio core (T13). Fades and changes are ramps on the audio clock and sounds start and
 * stop with `AudioNode.start/stop(time)`; no timers.
 */
export function createDronePlayer(audio: AudioCoreApi): DronePlayer {
  let token = 0;
  let current:
        | { ctx: AudioContext; master: GainNode; voice: VoiceNodes; frequency: number; sound: DroneSound }
    | undefined;

  const buildVoice = (
    ctx: AudioContext,
    sound: DroneSound,
    frequency: number,
    out: AudioNode,
  ): VoiceNodes => {
    const spec = VOICES[sound];
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    if (spec.partials) {
      const { real, imag } = periodicCoefficients(spec.partials);
      osc.setPeriodicWave(ctx.createPeriodicWave(real, imag));
    } else {
      osc.type = spec.wave;
    }
    osc.frequency.value = frequency;
    osc.frequency.setValueAtTime(frequency, t);
    const level = ctx.createGain();
    level.gain.setValueAtTime(spec.level, t);
    let filter: BiquadFilterNode | undefined;
    if (spec.lowpass) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(spec.lowpass.q, t);
      filter.frequency.setValueAtTime(frequency * spec.lowpass.harmonic, t);
      osc.connect(filter);
      filter.connect(level);
    } else {
      osc.connect(level);
    }
    level.connect(out);
    osc.start(t);
    return { osc, filter, level, lowpass: spec.lowpass?.harmonic };
  };

  /** Ramp a voice to silence by `end` and stop it then; disconnect when it has ended. */
  const releaseVoice = (voice: VoiceNodes, t: number, end: number, after?: () => void) => {
    try {
      voice.level.gain.cancelScheduledValues(t);
      voice.level.gain.setValueAtTime(voice.level.gain.value, t);
      voice.level.gain.linearRampToValueAtTime(0, end);
      voice.osc.stop(end);
    } catch {
      // Already stopped or the context is closed: nothing left to silence.
    }
    voice.osc.onended = () => {
      voice.osc.disconnect();
      voice.filter?.disconnect();
      voice.level.disconnect();
      after?.();
    };
  };

  const stop = (fadeOut = 0) => {
    token++;
    if (!current) return;
    const { ctx, master, voice } = current;
    current = undefined;
    const t = ctx.currentTime;
    const end = t + fadeTime(fadeOut);
    try {
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, end);
    } catch {
      // Context closed.
    }
    releaseVoice(voice, end, end, () => master.disconnect());
  };

  return {
    get playing() {
      return current !== undefined;
    },
    async start({ frequency, sound, volume, fadeIn }) {
      stop();
      const mine = ++token;
      const state = await audio.unlock();
      if (mine !== token) return 'ok';
      const ctx = audio.context;
      if (state !== 'running' || !ctx) return 'unavailable';
      try {
        const t = ctx.currentTime;
        const master = ctx.createGain();
        master.gain.setValueAtTime(0, t);
        master.gain.linearRampToValueAtTime(volumeGain(volume), t + fadeTime(fadeIn));
        master.connect(ctx.destination);
        const voice = buildVoice(ctx, sound, frequency, master);
        current = { ctx, master, voice, frequency, sound };
        return 'ok';
      } catch {
        return 'error';
      }
    },
    setFrequency(frequency) {
      if (!current) return;
      current.frequency = frequency;
      const { voice, ctx } = current;
      const t = ctx.currentTime;
      voice.osc.frequency.cancelScheduledValues(t);
      voice.osc.frequency.setValueAtTime(frequency, t);
      if (voice.filter && voice.lowpass) {
        voice.filter.frequency.cancelScheduledValues(t);
        voice.filter.frequency.setValueAtTime(frequency * voice.lowpass, t);
      }
    },
    setVolume(volume) {
      if (!current) return;
      const { master, ctx } = current;
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(volumeGain(volume), t + CHANGE_SECONDS);
    },
    setSound(sound) {
      if (!current || current.sound === sound) return;
      const { ctx, master, voice: old, frequency } = current;
      const t = ctx.currentTime;
      releaseVoice(old, t, t + CHANGE_SECONDS);
      const voice = buildVoice(ctx, sound, frequency, master);
      const target = VOICES[sound].level;
      voice.level.gain.setValueAtTime(0, t);
      voice.level.gain.linearRampToValueAtTime(target, t + CHANGE_SECONDS);
      current.voice = voice;
      current.sound = sound;
    },
    stop,
  };
}

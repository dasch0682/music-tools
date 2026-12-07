import type { AudioCoreApi, Cancel } from '../../core/audio';
import { createBeatClock, type BeatClock, type Click, type ClockPlan } from './clock';
import type { Subdivision } from './subdivision';
import type { Accent } from './meter';

/** Click sounds the player can choose (T19). */
export const SOUNDS = ['beep', 'wood', 'tick'] as const;
export type ClickSound = (typeof SOUNDS)[number];

/** Loudness of a click: the beat's accent, or `sub` for a subdivision click between beats. */
export type ClickLevel = Exclude<Accent, 'off'> | 'sub';

/**
 * How each click sound is made: a short oscillator blip with a fast decay. The pitch tells the
 * levels apart (loud highest, subdivisions lowest); the peak is `LEVEL_GAIN` per level, scaled by
 * the sound's `scale` so the harsher waveforms are not louder than the beep. Synthesised, no files.
 */
export const CLICK_SOUNDS: Readonly<
  Record<
    ClickSound,
    {
      wave: OscillatorType;
      hz: Readonly<Record<ClickLevel, number>>;
      seconds: number;
      scale: number;
    }
  >
> = {
  beep: {
    wave: 'sine',
    hz: { loud: 1760, normal: 1320, soft: 1320, sub: 990 },
    seconds: 0.04,
    scale: 1,
  },
  wood: {
    wave: 'triangle',
    hz: { loud: 1100, normal: 800, soft: 800, sub: 600 },
    seconds: 0.03,
    scale: 1,
  },
  tick: {
    wave: 'square',
    hz: { loud: 3000, normal: 2400, soft: 2400, sub: 1800 },
    seconds: 0.012,
    scale: 0.4,
  },
};
/** Peak gain per level before the sound's `scale`. */
export const LEVEL_GAIN: Readonly<Record<ClickLevel, number>> = {
  loud: 0.9,
  normal: 0.5,
  soft: 0.2,
  sub: 0.25,
};

/** Level of a click, or `undefined` when it is silent (accent off on the beat itself). */
export function clickLevel(click: Pick<Click, 'accent' | 'sub'>): ClickLevel | undefined {
  if (click.sub > 0) return 'sub';
  return click.accent === 'off' ? undefined : click.accent;
}

/** Delay between Start and the first click, so it is not scheduled in the past. */
export const START_DELAY = 0.1;

export type MetronomeStart = 'ok' | 'unavailable' | 'error';

export interface Metronome {
  readonly playing: boolean;
  /** Unlock audio and start (count-in first, if any). Call from a user gesture. */
  start(plan: ClockPlan & SoundPlan): Promise<MetronomeStart>;
  stop(): void;
  setTempo(tempo: number): void;
  setMeter(beats: number, accents: readonly Accent[]): void;
  setAccents(accents: readonly Accent[]): void;
  /** Subdivision and swing, from the next beat. */
  setSubdivision(sub: Subdivision, swing: number): void;
  /** Sound of the next clicks. */
  setSound(sound: ClickSound): void;
  /** Silent mode: no sound, `onClick` still runs (visual beat, vibration). */
  setSilent(silent: boolean): void;
}

/** Sound options of a start (default: beep, not silent). */
export interface SoundPlan {
  sound?: ClickSound;
  silent?: boolean;
}

/**
 * Metronome on the shared audio core (T13): the look-ahead loop asks the beat clock for the
 * clicks due soon and starts each with `AudioNode.start(time)` (sample-accurate, no timers for
 * sound). `onClick` is called near each click's time through `atTime`, for visuals only.
 */
export function createMetronome(
  audio: AudioCoreApi,
  onClick: (click: Click) => void = () => undefined,
): Metronome {
  let token = 0;
  let clock: BeatClock | undefined;
  let cancelLoop: Cancel | undefined;
  const visuals = new Set<Cancel>();
  const sounding = new Set<{ osc: OscillatorNode; gain: GainNode }>();
  let sound: ClickSound = 'beep';
  let silent = false;

  function schedule(ctx: AudioContext, click: Click) {
    const level = silent ? undefined : clickLevel(click);
    if (level) {
      const shape = CLICK_SOUNDS[sound];
      const end = click.time + shape.seconds;
      const osc = ctx.createOscillator();
      osc.type = shape.wave;
      osc.frequency.value = shape.hz[level];
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, click.time);
      gain.gain.linearRampToValueAtTime(LEVEL_GAIN[level] * shape.scale, click.time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      const node = { osc, gain };
      sounding.add(node);
      osc.onended = () => {
        sounding.delete(node);
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(click.time);
      osc.stop(end);
    }
    const cancel = audio.atTime(click.time, () => {
      visuals.delete(cancel);
      onClick(click);
    });
    visuals.add(cancel);
  }

  function stop() {
    token++;
    cancelLoop?.();
    cancelLoop = undefined;
    clock = undefined;
    visuals.forEach((c) => c());
    visuals.clear();
    for (const { osc, gain } of sounding) {
      try {
        osc.stop();
      } catch {
        // Already stopped.
      }
      osc.disconnect();
      gain.disconnect();
    }
    sounding.clear();
  }

  return {
    get playing() {
      return clock !== undefined;
    },
    async start(plan) {
      stop();
      sound = plan.sound ?? 'beep';
      silent = plan.silent ?? false;
      const mine = ++token;
      const state = await audio.unlock();
      if (mine !== token) return 'ok';
      const ctx = audio.context;
      if (state !== 'running' || !ctx) return 'unavailable';
      try {
        const c = createBeatClock(audio.now() + START_DELAY, plan);
        clock = c;
        cancelLoop = audio.lookahead((until) => {
          for (const click of c.clicks(until)) schedule(ctx, click);
        });
        return 'ok';
      } catch {
        stop();
        return 'error';
      }
    },
    stop,
    setTempo: (tempo) => clock?.setTempo(tempo),
    setMeter: (beats, accents) => clock?.setMeter(beats, accents),
    setAccents: (accents) => clock?.setAccents(accents),
    setSubdivision: (sub, swing) => clock?.setSubdivision(sub, swing),
    setSound: (s) => void (sound = s),
    setSilent: (s) => void (silent = s),
  };
}

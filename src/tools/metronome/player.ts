import type { AudioCoreApi, Cancel } from '../../core/audio';
import { createBeatClock, type BeatClock, type Click, type ClockPlan } from './clock';
import type { Accent } from './meter';

/**
 * Click sound per accent: a short sine blip with a fast decay. Loud is higher and louder;
 * soft is quieter; off is silent. (Click sound choice comes with T19.)
 */
export const CLICK_SOUNDS: Readonly<Record<Exclude<Accent, 'off'>, { hz: number; gain: number }>> =
  {
    loud: { hz: 1760, gain: 0.9 },
    normal: { hz: 1320, gain: 0.5 },
    soft: { hz: 1320, gain: 0.2 },
  };
/** Length of one click, seconds. */
export const CLICK_SECONDS = 0.04;
/** Delay between Start and the first click, so it is not scheduled in the past. */
export const START_DELAY = 0.1;

export type MetronomeStart = 'ok' | 'unavailable' | 'error';

export interface Metronome {
  readonly playing: boolean;
  /** Unlock audio and start (count-in first, if any). Call from a user gesture. */
  start(plan: ClockPlan): Promise<MetronomeStart>;
  stop(): void;
  setTempo(tempo: number): void;
  setMeter(beats: number, accents: readonly Accent[]): void;
  setAccents(accents: readonly Accent[]): void;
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

  function schedule(ctx: AudioContext, click: Click) {
    if (click.accent !== 'off') {
      const { hz, gain: level } = CLICK_SOUNDS[click.accent];
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = hz;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, click.time);
      gain.gain.linearRampToValueAtTime(level, click.time + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.001, click.time + CLICK_SECONDS);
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
      osc.stop(click.time + CLICK_SECONDS);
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
  };
}

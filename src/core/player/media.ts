/**
 * Playback through an `HTMLMediaElement` (SPEC §9 Recorder, Looper). Speed changes keep the
 * pitch with the browser's own time-stretching (`preservesPitch`); why no library:
 * docs/adr/0003-player-speed.md. The element is passed in, so the logic is tested with a fake.
 */
import { clampSpeed, clampTime, loopJump, startTime, type LoopRange } from './loop';

/** The parts of `HTMLMediaElement` the Player uses. */
export interface PlayerMedia {
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  playbackRate: number;
  defaultPlaybackRate: number;
  preservesPitch?: boolean;
  play(): Promise<void>;
  pause(): void;
}

/** Older prefixed names of `preservesPitch` (WebKit, Gecko). */
interface PrefixedPitch {
  webkitPreservesPitch?: boolean;
  mozPreservesPitch?: boolean;
}

/**
 * Whether the element offers pitch-kept speed changes (standard or prefixed property).
 * Feature detection only: how well each browser does it is not verified.
 */
export function keepsPitch(media: object): boolean {
  return (
    'preservesPitch' in media || 'webkitPreservesPitch' in media || 'mozPreservesPitch' in media
  );
}

/** Set the speed with pitch kept. Returns the speed applied (clamped to the allowed range). */
export function applySpeed(media: PlayerMedia, speed: number): number {
  const rate = clampSpeed(speed);
  const m = media as PlayerMedia & PrefixedPitch;
  if ('preservesPitch' in m) m.preservesPitch = true;
  if ('webkitPreservesPitch' in m) m.webkitPreservesPitch = true;
  if ('mozPreservesPitch' in m) m.mozPreservesPitch = true;
  // A new source resets `playbackRate` to `defaultPlaybackRate`: set both.
  m.defaultPlaybackRate = rate;
  m.playbackRate = rate;
  return rate;
}

export interface PlayerControl {
  /** Start playing (at A when the loop is on and the position is outside it). */
  play(): Promise<void>;
  pause(): void;
  seek(time: number): void;
  setSpeed(speed: number): number;
  /**
   * Call often while playing (every animation frame): keeps the A–B loop. Returns the current
   * time after any jump.
   */
  tick(): number;
}

/**
 * Control one media element. `duration()` is the known length (the element's own may be
 * missing for some recorded files); `loop()` is the active A–B loop, or undefined when off.
 */
export function createPlayerControl(
  media: PlayerMedia,
  duration: () => number,
  loop: () => LoopRange | undefined,
): PlayerControl {
  const seek = (time: number) => {
    media.currentTime = clampTime(time, duration());
  };
  return {
    play: async () => {
      const at = startTime(media.currentTime, loop());
      const end = duration();
      if (at !== media.currentTime) seek(at);
      else if (end > 0 && media.currentTime >= end) seek(0);
      await media.play();
    },
    pause: () => media.pause(),
    seek,
    setSpeed: (speed) => applySpeed(media, speed),
    tick: () => {
      const to = loopJump(media.currentTime, loop());
      if (to !== undefined) seek(to);
      return media.currentTime;
    },
  };
}

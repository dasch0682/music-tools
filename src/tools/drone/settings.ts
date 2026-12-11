import type { SettingDef } from '../../core/settings';
import { MAX_OCTAVE, MIN_OCTAVE } from './pitch';
import { DRONE_SOUNDS, type DroneSound } from './voices';

/**
 * Drone settings (T20). A4, transposition, note names and temperament are the shared music
 * settings (`core.music.*`), read through the cascade.
 */
const LEVELS = ['app', 'preset', 'tool', 'piece'] as const;

/** Picked note as written for the current transposition: pitch class 0 (C) … 11 (B). */
export const noteSetting: SettingDef<number> = {
  id: 'drone.note',
  type: 'number',
  default: 9,
  levels: LEVELS,
  labelKey: 'drone.settings.note',
  min: 0,
  max: 11,
  step: 1,
  hidden: true,
};

/** Octave of the picked note (scientific pitch notation, C4 = middle C). */
export const octaveSetting: SettingDef<number> = {
  id: 'drone.octave',
  type: 'number',
  default: 3,
  levels: LEVELS,
  labelKey: 'drone.settings.octave',
  min: MIN_OCTAVE,
  max: MAX_OCTAVE,
  step: 1,
  hidden: true,
};

/** Sound type. */
export const soundSetting: SettingDef<DroneSound> = {
  id: 'drone.sound',
  type: 'enum',
  default: 'organ',
  levels: LEVELS,
  labelKey: 'drone.settings.sound',
  options: DRONE_SOUNDS.map((v) => ({ value: v, labelKey: `drone.sound.${v}` })),
};

/** Volume 0–100. */
export const volumeSetting: SettingDef<number> = {
  id: 'drone.volume',
  type: 'number',
  default: 60,
  levels: LEVELS,
  labelKey: 'drone.settings.volume',
  min: 0,
  max: 100,
  step: 1,
};

/** Longest fade, seconds. */
export const MAX_FADE = 10;

/** Fade-in time when the drone starts, seconds. */
export const fadeInSetting: SettingDef<number> = {
  id: 'drone.fadeIn',
  type: 'number',
  default: 0.5,
  levels: LEVELS,
  labelKey: 'drone.settings.fadeIn',
  hintKey: 'drone.settings.fadeIn.hint',
  unitKey: 'settings.unit.seconds',
  min: 0,
  max: MAX_FADE,
  step: 0.1,
};

/** Fade-out time when the drone is stopped with its button or key, seconds. */
export const fadeOutSetting: SettingDef<number> = {
  id: 'drone.fadeOut',
  type: 'number',
  default: 0.5,
  levels: LEVELS,
  labelKey: 'drone.settings.fadeOut',
  hintKey: 'drone.settings.fadeOut.hint',
  unitKey: 'settings.unit.seconds',
  min: 0,
  max: MAX_FADE,
  step: 0.1,
};

export const droneSettings: readonly SettingDef[] = [
  noteSetting,
  octaveSetting,
  soundSetting,
  volumeSetting,
  fadeInSetting,
  fadeOutSetting,
] as readonly SettingDef[];

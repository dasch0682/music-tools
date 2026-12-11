import type { SettingDef } from '../../core/settings';
import { BEAT_UNITS, MAX_BEATS, MIN_BEATS, type Accent } from './meter';
import { SOUNDS, type ClickSound } from './player';
import { MAX_SWING, MIN_SWING, SUBDIVISIONS, type Subdivision } from './subdivision';
import { DEFAULT_TEMPO, MAX_TEMPO, MIN_TEMPO } from './tempo';

const LEVELS = ['app', 'preset', 'tool', 'piece'] as const;

/** Tempo in beats per minute of the beat unit (T18). */
export const tempoSetting: SettingDef<number> = {
  id: 'metronome.tempo',
  type: 'number',
  default: DEFAULT_TEMPO,
  levels: LEVELS,
  labelKey: 'metronome.settings.tempo',
  hintKey: 'metronome.settings.tempo.hint',
  unitKey: 'settings.unit.bpm',
  min: MIN_TEMPO,
  max: MAX_TEMPO,
  step: 1,
};

/** Beats per bar, the top number of the time signature (1–16; odd meters included). */
export const beatsSetting: SettingDef<number> = {
  id: 'metronome.beats',
  type: 'number',
  default: 4,
  levels: LEVELS,
  labelKey: 'metronome.settings.beats',
  hintKey: 'metronome.settings.beats.hint',
  min: MIN_BEATS,
  max: MAX_BEATS,
  step: 1,
};

/** Beat unit, the bottom number of the time signature. */
export const unitSetting: SettingDef<number> = {
  id: 'metronome.unit',
  type: 'enum',
  default: 4,
  levels: LEVELS,
  labelKey: 'metronome.settings.unit',
  hintKey: 'metronome.settings.unit.hint',
  options: BEAT_UNITS.map((u) => ({ value: u, labelKey: `metronome.unit.${u}` })),
};

/**
 * Accent per beat (`loud`, `normal`, `soft`, `off`), by position. Empty or missing entries read
 * as the default (first beat loud, others normal); see `accentsFor`. Edited by the beat buttons.
 */
export const accentsSetting: SettingDef<readonly Accent[]> = {
  id: 'metronome.accents',
  type: 'json',
  default: [],
  levels: LEVELS,
  labelKey: 'metronome.settings.accents',
  hidden: true,
};

/** Count-in bars before the music starts (0 = no count-in). */
export const countInSetting: SettingDef<number> = {
  id: 'metronome.countIn',
  type: 'number',
  default: 0,
  levels: LEVELS,
  labelKey: 'metronome.settings.countIn',
  hintKey: 'metronome.settings.countIn.hint',
  min: 0,
  max: 4,
  step: 1,
};

/** Clicks between the beats (T19): none, eighths, triplets or sixteenths. */
export const subdivisionSetting: SettingDef<Subdivision> = {
  id: 'metronome.subdivision',
  type: 'enum',
  default: 'none',
  levels: LEVELS,
  labelKey: 'metronome.settings.subdivision',
  hintKey: 'metronome.settings.subdivision.hint',
  options: SUBDIVISIONS.map((v) => ({ value: v, labelKey: `metronome.subdivision.${v}` })),
};

/** Swing in percent of a pair taken by its first note: 50 = straight, 75 = 3:1 (T19). */
export const swingSetting: SettingDef<number> = {
  id: 'metronome.swing',
  type: 'number',
  default: MIN_SWING,
  levels: LEVELS,
  labelKey: 'metronome.settings.swing',
  hintKey: 'metronome.settings.swing.hint',
  unitKey: 'settings.unit.percent',
  min: MIN_SWING,
  max: MAX_SWING,
  step: 1,
};

/** Click sound (T19). */
export const soundSetting: SettingDef<ClickSound> = {
  id: 'metronome.sound',
  type: 'enum',
  default: 'beep',
  levels: LEVELS,
  labelKey: 'metronome.settings.sound',
  options: SOUNDS.map((v) => ({ value: v, labelKey: `metronome.sound.${v}` })),
};

/** Silent mode: no click sound; the visual beat (and vibration, if on) keeps time (T19). */
export const silentSetting: SettingDef<boolean> = {
  id: 'metronome.silent',
  type: 'boolean',
  default: false,
  levels: LEVELS,
  labelKey: 'metronome.settings.silent',
  hintKey: 'metronome.settings.silent.hint',
};

/** Vibrate on each beat where the device can (T19). */
export const vibrateSetting: SettingDef<boolean> = {
  id: 'metronome.vibrate',
  type: 'boolean',
  default: false,
  levels: LEVELS,
  labelKey: 'metronome.settings.vibrate',
  hintKey: 'metronome.settings.vibrate.hint',
};

export const metronomeSettings: readonly SettingDef[] = [
  tempoSetting,
  beatsSetting,
  unitSetting,
  accentsSetting,
  countInSetting,
  subdivisionSetting,
  swingSetting,
  soundSetting,
  silentSetting,
  vibrateSetting,
] as readonly SettingDef[];

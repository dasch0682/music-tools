import type { SettingDef } from '../../core/settings';
import { BEAT_UNITS, MAX_BEATS, MIN_BEATS, type Accent } from './meter';
import { DEFAULT_TEMPO, MAX_TEMPO, MIN_TEMPO } from './tempo';

const LEVELS = ['app', 'preset', 'tool', 'piece'] as const;

/** Tempo in beats per minute of the beat unit (T18). */
export const tempoSetting: SettingDef<number> = {
  id: 'metronome.tempo',
  type: 'number',
  default: DEFAULT_TEMPO,
  levels: LEVELS,
  labelKey: 'metronome.settings.tempo',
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
  min: 0,
  max: 4,
  step: 1,
};

export const metronomeSettings: readonly SettingDef[] = [
  tempoSetting,
  beatsSetting,
  unitSetting,
  accentsSetting,
  countInSetting,
] as readonly SettingDef[];

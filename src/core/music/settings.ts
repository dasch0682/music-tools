import type { SettingDef } from '../settings/types';
import { DEFAULT_A4 } from './pitch';
import type { NoteNamingSetting } from './naming';
import type { Transposition } from './transposition';

/**
 * Shared music settings (SPEC §5, §9): one A4 reference, one transposition and one note naming
 * for every tool that needs them (Tuner, Drone, …). They cascade app → preset → tool → piece, so
 * a tool can still have its own value. Read them only through the settings cascade.
 */
const LEVELS = ['app', 'preset', 'tool', 'piece'] as const;

/** A4 reference in Hz. Range from SPEC §9 (Tuner: "e.g. 415–466 Hz"). */
export const a4Setting: SettingDef<number> = {
  id: 'core.music.a4',
  type: 'number',
  default: DEFAULT_A4,
  levels: LEVELS,
  labelKey: 'core.music.settings.a4',
  min: 415,
  max: 466,
  step: 1,
};

/** Transposing instrument: notes are shown as written for it (concert = as sounding). */
export const transpositionSetting: SettingDef<Transposition> = {
  id: 'core.music.transposition',
  type: 'enum',
  default: 'concert',
  levels: LEVELS,
  labelKey: 'core.music.settings.transposition',
  options: [
    { value: 'concert', labelKey: 'core.music.transposition.concert' },
    { value: 'Bb', labelKey: 'core.music.transposition.Bb' },
    { value: 'Eb', labelKey: 'core.music.transposition.Eb' },
    { value: 'F', labelKey: 'core.music.transposition.F' },
  ],
};

/** Note names: follow the language (default), or force letters / solfège (SPEC §4). */
export const noteNamingSetting: SettingDef<NoteNamingSetting> = {
  id: 'core.music.noteNaming',
  type: 'enum',
  default: 'auto',
  levels: LEVELS,
  labelKey: 'core.music.settings.noteNaming',
  options: [
    { value: 'auto', labelKey: 'core.music.noteNaming.auto' },
    { value: 'letters', labelKey: 'core.music.noteNaming.letters' },
    { value: 'solfege', labelKey: 'core.music.noteNaming.solfege' },
  ],
};

export const musicSettings: readonly SettingDef[] = [
  a4Setting,
  transpositionSetting,
  noteNamingSetting,
] as readonly SettingDef[];

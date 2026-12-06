/** Note naming per language (SPEC §4), with an override through the settings cascade. */
import type { LanguageCode } from '../i18n';

/** Naming systems. `solfege` spelling depends on the language (FR: Ré, ES: Re). */
export type NoteNaming = 'letters' | 'solfege';

/** What a setting can hold: follow the language, or force a system. */
export type NoteNamingSetting = 'auto' | NoteNaming;

export const NOTE_NAMING_SETTINGS: readonly NoteNamingSetting[] = ['auto', 'letters', 'solfege'];

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const SOLFEGE: Record<LanguageCode, readonly string[]> = {
  en: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'],
  es: ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'],
  fr: ['Do', 'Ré', 'Mi', 'Fa', 'Sol', 'La', 'Si'],
};

export const SHARP = '♯';
export const FLAT = '♭';

/** The naming system a language uses by default: letters in English, solfège in ES/FR. */
export function defaultNaming(language: LanguageCode): NoteNaming {
  return language === 'en' ? 'letters' : 'solfege';
}

/** Resolve the effective system from the language and the (cascade) setting. */
export function resolveNaming(
  language: LanguageCode,
  setting: NoteNamingSetting = 'auto',
): NoteNaming {
  return setting === 'auto' ? defaultNaming(language) : setting;
}

export type Accidental = 'sharp' | 'flat';

const SHARP_STEPS = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6] as const; // degree index per pitch class
const SHARP_ACC = [false, true, false, true, false, false, true, false, true, false, true, false];
const FLAT_STEPS = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6] as const;
const FLAT_ACC = [false, true, false, true, false, false, true, false, true, false, true, false];

export interface NoteNameOptions {
  language: LanguageCode;
  /** Override from the cascade; default `auto`. */
  naming?: NoteNamingSetting;
  /** How to spell black keys; default `sharp`. */
  accidental?: Accidental;
  /** Append the octave number (scientific pitch notation, C4 = middle C = MIDI 60). */
  octave?: boolean;
}

/** Pitch class name without octave, e.g. `C♯`, `Ré♭`. */
export function pitchClassName(
  pitchClass: number,
  { language, naming = 'auto', accidental = 'sharp' }: NoteNameOptions,
): string {
  const pc = ((Math.round(pitchClass) % 12) + 12) % 12;
  const steps = accidental === 'sharp' ? SHARP_STEPS : FLAT_STEPS;
  const acc = accidental === 'sharp' ? SHARP_ACC : FLAT_ACC;
  const names = resolveNaming(language, naming) === 'letters' ? LETTERS : SOLFEGE[language];
  return (names[steps[pc] ?? 0] ?? '') + (acc[pc] ? (accidental === 'sharp' ? SHARP : FLAT) : '');
}

/** Name of a whole MIDI note, optionally with octave. */
export function noteName(midi: number, options: NoteNameOptions): string {
  const rounded = Math.round(midi);
  const name = pitchClassName(rounded, options);
  return options.octave ? `${name}${Math.floor(rounded / 12) - 1}` : name;
}

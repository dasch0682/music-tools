import { LANGUAGES, extraLanguages, language, type Translate } from '../../core/i18n';
import { defaultPreset } from '../shell/settings';

/** One choice of a picker. `label` is shown as is (already translated, or a name). */
export interface PickerOption {
  value: string;
  label: string;
}

/**
 * Choices for a setting whose values are not fixed in its definition (language names, preset
 * names). `multiple` = several values (stored as a list, in option order).
 */
export interface Picker {
  multiple?: boolean;
  options: readonly PickerOption[];
}

/** Setting id → picker. */
export type Pickers = Readonly<Record<string, Picker>>;

/**
 * Pickers of the core settings that need one (SPEC §13 D6): the default language (one of the
 * app's languages), additional languages (several, the default excluded) and the default preset
 * (none, or one of the existing presets by name). Language names come from code, not
 * translations (SPEC §4).
 */
export function corePickers(input: {
  presets: readonly { id: string; name: string }[];
  language: string;
  t: Translate;
}): Pickers {
  const languages = LANGUAGES.map((l) => ({ value: l.code, label: l.name }));
  return {
    [language.id]: { options: languages },
    [extraLanguages.id]: {
      multiple: true,
      options: languages.filter((l) => l.value !== input.language),
    },
    [defaultPreset.id]: {
      options: [
        { value: '', label: input.t('settings.picker.noPreset') },
        ...input.presets.map((p) => ({ value: p.id, label: p.name })),
      ],
    },
  };
}

/** Whether `value` is allowed by the picker. */
export function pickerAllows(picker: Picker, value: unknown): boolean {
  const ok = (v: unknown) => picker.options.some((o) => o.value === v);
  if (picker.multiple) return Array.isArray(value) && value.every(ok);
  return ok(value);
}

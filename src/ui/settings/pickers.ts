import { LANGUAGES, enabledLanguagesSetting, language, type Translate } from '../../core/i18n';
import type { SettingDef } from '../../core/settings';
import { defaultPreset } from '../shell/settings';

/** One choice of a picker. `label` is shown as is (already translated, or a name). */
export interface PickerOption {
  value: string;
  label: string;
}

/**
 * Choices for a setting whose values are not fixed in its definition (language names, preset
 * names). `multiple` = several values, stored as an ordered list: a newly ticked value is added
 * at the end, an unticked one removed, the others keep their order.
 */
export interface Picker {
  multiple?: boolean;
  options: readonly PickerOption[];
  /**
   * With `multiple`: one of the ticked values is also marked (a radio per option) and stored in
   * this other setting, e.g. the default language among the enabled ones (SPEC §13 D16). The
   * marked value cannot be unticked; marking an unticked value ticks it.
   */
  marker?: { setting: SettingDef<string>; labelKey: string };
}

/** Setting id → picker. */
export type Pickers = Readonly<Record<string, Picker>>;

/**
 * Pickers of the core settings that need one (SPEC §13 D6, D16): the enabled languages (several,
 * in their stored order) with the default language marked among them, and the default preset
 * (none, or one of the existing presets by name). Language names come from code, not
 * translations (SPEC §4).
 */
export function corePickers(input: {
  presets: readonly { id: string; name: string }[];
  t: Translate;
}): Pickers {
  return {
    [enabledLanguagesSetting.id]: {
      multiple: true,
      options: LANGUAGES.map((l) => ({ value: l.code, label: l.name })),
      marker: { setting: language, labelKey: 'core.i18n.settings.defaultMarker' },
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

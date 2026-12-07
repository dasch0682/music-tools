import type { SettingDef } from '../settings';

/**
 * The default language: the UI is shown in it (SPEC §4). It is the cursor in the enabled
 * languages (`core.language.enabled`): the quick switch moves it to another enabled language and
 * keeps the others (SPEC §13 D16).
 */
export const language: SettingDef<string> = {
  id: 'core.language',
  type: 'string',
  default: 'en',
  levels: ['app'],
  labelKey: 'core.i18n.settings.language',
};

/**
 * The enabled languages, in the order the quick switch shows them (SPEC §4, §13 D16). Always
 * holds at least one language and always includes the default language (`core.language`, the
 * cursor): `keepLanguagesConsistent` restores that if anything breaks it. Replaces the former
 * "additional languages" list (schema v5 migration).
 */
export const enabledLanguagesSetting: SettingDef<string[]> = {
  id: 'core.language.enabled',
  type: 'json',
  default: ['en'],
  levels: ['app'],
  labelKey: 'core.i18n.settings.enabledLanguages',
};

/** Set once the first-launch language screens were completed. */
export const languageSetupDone: SettingDef<boolean> = {
  id: 'core.language.setupDone',
  type: 'boolean',
  default: false,
  levels: ['app'],
  labelKey: 'core.i18n.settings.setupDone',
  hidden: true,
};

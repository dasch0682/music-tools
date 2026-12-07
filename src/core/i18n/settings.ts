import type { SettingDef } from '../settings';

/** The default language; the UI is shown in it (SPEC §4). Overridable per level later (SPEC §5). */
export const language: SettingDef<string> = {
  id: 'core.language',
  type: 'string',
  default: 'en',
  levels: ['app'],
  labelKey: 'core.i18n.settings.language',
};

/**
 * Additional languages for the quick switch (the default language is always enabled). Never
 * contains the default language: `keepDefaultOutOfExtra` removes it (SPEC §13 D15).
 */
export const extraLanguages: SettingDef<string[]> = {
  id: 'core.language.extra',
  type: 'json',
  default: [],
  levels: ['app'],
  labelKey: 'core.i18n.settings.extraLanguages',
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

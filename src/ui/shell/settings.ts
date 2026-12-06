import type { SettingDef } from '../../core/settings';

/** Preset opened at start; empty = show the launch screen (SPEC §3). */
export const defaultPreset: SettingDef<string> = {
  id: 'core.defaultPreset',
  type: 'string',
  default: '',
  levels: ['app'],
  labelKey: 'shell.settings.defaultPreset',
};

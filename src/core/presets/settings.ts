import type { SettingDef } from '../settings';

/**
 * Current mode of a tool (e.g. Tuner → Listen / Play). Kept per tool in "All tools" and per
 * preset, so a preset records its modes and "All tools" remembers the last one. Written by the
 * shell; no settings-menu control. An id the tool does not have is ignored.
 */
export const toolMode: SettingDef<string> = {
  id: 'core.toolMode',
  type: 'string',
  default: '',
  levels: ['tool'],
  labelKey: 'core.presets.toolMode',
  hidden: true,
};

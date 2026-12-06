import type { SettingDef } from '../settings/types';

/** Colour theme (SPEC §9 / §5). `system` follows the device setting and is the default. */
export type ThemeChoice = 'light' | 'dark' | 'system';

/** Text and control size steps (SPEC §5: adjustable text and control size). */
export type TextSizeChoice = 'standard' | 'large' | 'xlarge';

/** Root font size per step; controls use rem, so they scale with it. */
export const TEXT_SCALE_PERCENT: Readonly<Record<TextSizeChoice, number>> = {
  standard: 100,
  large: 125,
  xlarge: 150,
};

/** Applies to the app, a preset, and the screens shown with them (not per tool: the whole page). */
export const theme: SettingDef<ThemeChoice> = {
  id: 'core.theme',
  type: 'enum',
  default: 'system',
  levels: ['app', 'preset'],
  labelKey: 'core.theme.settings.theme',
  options: [
    { value: 'system', labelKey: 'core.theme.option.system' },
    { value: 'light', labelKey: 'core.theme.option.light' },
    { value: 'dark', labelKey: 'core.theme.option.dark' },
  ],
};

/** Applies to the app and presets (the whole page, like the theme). */
export const textSize: SettingDef<TextSizeChoice> = {
  id: 'core.textSize',
  type: 'enum',
  default: 'standard',
  levels: ['app', 'preset'],
  labelKey: 'core.theme.settings.textSize',
  options: [
    { value: 'standard', labelKey: 'core.theme.option.standard' },
    { value: 'large', labelKey: 'core.theme.option.large' },
    { value: 'xlarge', labelKey: 'core.theme.option.xlarge' },
  ],
};

import type { SettingDef, SettingValue } from '../settings/types';

/** Pedal / page-turner keys per action id: `{ toggle: ['PageDown'] }` (`KeyboardEvent.key` values). */
export type PedalMap = { readonly [actionId: string]: readonly string[] };

const LEVELS = ['app', 'preset', 'tool'] as const;

/** Keyboard shortcuts of a tool's actions are on (SPEC §8). Cascade: app, preset, tool. */
export const keyboardEnabled: SettingDef<boolean> = {
  id: 'core.handsfree.keyboard',
  type: 'boolean',
  default: true,
  levels: LEVELS,
  labelKey: 'core.handsfree.keyboard',
};

/** Foot pedal / page turner keys are on. Cascade: app, preset, tool. */
export const pedalEnabled: SettingDef<boolean> = {
  id: 'core.handsfree.pedal',
  type: 'boolean',
  default: true,
  levels: LEVELS,
  labelKey: 'core.handsfree.pedal',
};

/** The big tap zone is shown (tap anywhere there = the tool's `toggle` action). Off by default. */
export const tapZoneEnabled: SettingDef<boolean> = {
  id: 'core.handsfree.tapZone',
  type: 'boolean',
  default: false,
  levels: LEVELS,
  labelKey: 'core.handsfree.tapZone',
};

/**
 * Pedal key mapping, kept per tool (and per preset, like every tool value). No default keys:
 * pedals differ, so the user teaches each one. Edited in the hands-free help, no generic control.
 */
export const pedalKeys: SettingDef<PedalMap> = {
  id: 'core.handsfree.pedalKeys',
  type: 'json',
  default: {},
  levels: ['tool'],
  labelKey: 'core.handsfree.pedalKeys',
  hidden: true,
};

export const handsFreeSettings: readonly SettingDef<SettingValue>[] = [
  keyboardEnabled,
  pedalEnabled,
  tapZoneEnabled,
  pedalKeys,
] as readonly SettingDef<SettingValue>[];

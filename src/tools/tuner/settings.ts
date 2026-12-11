import type { SettingDef } from '../../core/settings';
import { CHROMATIC, TUNINGS } from './tunings';

/**
 * Microphone sensitivity of the Tuner (SPEC §9 "Mic sensitivity / noise threshold"), 0–100.
 * Higher = quieter sounds are measured. It sets the noise gate: see `thresholdDbFor`.
 */
export const sensitivitySetting: SettingDef<number> = {
  id: 'tuner.sensitivity',
  type: 'number',
  default: 50,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'tuner.settings.sensitivity',
  hintKey: 'tuner.settings.sensitivity.hint',
  min: 0,
  max: 100,
  step: 1,
};

/** Gate at sensitivity 0 and 100, dBFS RMS. Linear in between (50 → −50 dBFS). */
export const THRESHOLD_DB_AT_0 = -20;
export const THRESHOLD_DB_AT_100 = -80;

/** Noise threshold in dBFS for a sensitivity value (clamped to 0–100). */
export function thresholdDbFor(sensitivity: number): number {
  const s = Math.min(100, Math.max(0, Number.isFinite(sensitivity) ? sensitivity : 50));
  return THRESHOLD_DB_AT_0 + ((THRESHOLD_DB_AT_100 - THRESHOLD_DB_AT_0) * s) / 100;
}

/**
 * String preset of the Tuner (T16): `chromatic` (no preset, the default) or one of `TUNINGS`.
 * Set by the Tuner's own picker at the tool level; cascades like any setting.
 */
export const tuningSetting: SettingDef<string> = {
  id: 'tuner.tuning',
  type: 'enum',
  default: CHROMATIC,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'tuner.settings.tuning',
  hintKey: 'tuner.settings.tuning.hint',
  options: [
    { value: CHROMATIC, labelKey: 'tuner.tuning.chromatic' },
    ...TUNINGS.map((t) => ({ value: t.id, labelKey: t.labelKey })),
  ],
};

export const tunerSettings: readonly SettingDef[] = [
  sensitivitySetting,
  tuningSetting,
] as readonly SettingDef[];

import type { SettingDef } from '../../core/settings';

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

export const tunerSettings: readonly SettingDef[] = [sensitivitySetting] as readonly SettingDef[];

import type { SettingDef } from '../settings/types';

/** Inactivity timeout before the shell releases the screen wake lock (SPEC §13 D4). App level only; min 1 (no "never", no off). Shown in the Display drawer of the settings (D24). */
export const wakeLockTimeoutMinutes: SettingDef<number> = {
  id: 'core.wakeLock.timeoutMinutes',
  type: 'number',
  default: 10,
  levels: ['app'],
  labelKey: 'core.wakelock.timeoutMinutes',
  min: 1,
  step: 1,
};

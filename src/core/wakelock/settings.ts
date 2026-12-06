import type { SettingDef } from '../settings/types';

/** Inactivity timeout before the shell releases the screen wake lock. App level only (for now). */
export const wakeLockTimeoutMinutes: SettingDef<number> = {
  id: 'core.wakeLock.timeoutMinutes',
  type: 'number',
  default: 10,
  levels: ['app'],
  labelKey: 'core.settings.wakeLockTimeout',
  min: 1,
  step: 1,
};

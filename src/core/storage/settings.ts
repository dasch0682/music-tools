import type { SettingDef, SettingsApi, Unsubscribe } from '../settings/types';
import { MB } from './data';
import type { StorageApi } from './types';

/** Fixed cap of the default data space (1 GB = 1024 MB; D12, owner-approved starting value). */
export const DATA_SPACE_CAP_MB = 1024;
/** Share of the browser-reported quota used for the default data space (D12). */
export const DATA_SPACE_QUOTA_SHARE = 0.5;

/**
 * Default of the data space limit: the smaller of 1 GB and 50 % of the quota the browser
 * reports, in whole MB (at least 1). Computed at app start; 1 GB when no quota is reported.
 */
export function defaultMaxDataMb(quotaBytes: number | undefined): number {
  if (quotaBytes === undefined || !Number.isFinite(quotaBytes) || quotaBytes <= 0) {
    return DATA_SPACE_CAP_MB;
  }
  return Math.max(
    1,
    Math.min(DATA_SPACE_CAP_MB, Math.floor((quotaBytes * DATA_SPACE_QUOTA_SHARE) / MB)),
  );
}

/** Maximum space for data in MB (D12). App level only. The default depends on the device. */
export function maxDataMbSetting(quotaBytes: number | undefined): SettingDef<number> {
  return {
    id: 'core.storage.maxDataMb',
    type: 'number',
    default: defaultMaxDataMb(quotaBytes),
    levels: ['app'],
    labelKey: 'core.storage.maxDataMb',
    min: 1,
    step: 1,
  };
}

/** Maximum size of one stored file and of one import in MB (D14). App level only. */
export const maxFileMb: SettingDef<number> = {
  id: 'core.storage.maxFileMb',
  type: 'number',
  default: 5,
  levels: ['app'],
  labelKey: 'core.storage.maxFileMb',
  min: 1,
  step: 1,
};

/**
 * Register both data settings (the space default from the reported quota) and keep the
 * storage limits in line with them. Returns a function that stops following the settings.
 */
export function connectDataLimits(
  settings: SettingsApi,
  storage: Pick<StorageApi, 'setDataLimits'> | undefined,
  quotaBytes: number | undefined,
): Unsubscribe {
  const maxDataMb = settings.getDef('core.storage.maxDataMb')
    ? ('core.storage.maxDataMb' as const)
    : settings.register(maxDataMbSetting(quotaBytes));
  const fileDef = settings.getDef(maxFileMb.id) ? maxFileMb.id : settings.register(maxFileMb);
  if (!storage) return () => undefined;
  const offData = settings.subscribe<number>(maxDataMb, {}, (mb) =>
    storage.setDataLimits({ maxDataBytes: mb * MB }),
  );
  const offFile = settings.subscribe<number>(fileDef, {}, (mb) =>
    storage.setDataLimits({ maxFileBytes: mb * MB }),
  );
  return () => {
    offData();
    offFile();
  };
}

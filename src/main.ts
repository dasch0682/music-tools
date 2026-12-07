import { mount } from 'svelte';
import App from './App.svelte';
import { openHistory } from './core/history';
import { openAppPresets } from './core/presets';
import { openAppSettings } from './core/settings';
import { migrateStoredSettings } from './core/schema';
import { openStorage, type StorageApi } from './core/storage';

const target = document.getElementById('app');
if (!target) throw new Error('Missing #app element');
const root = target;

/** Load the persisted settings and presets first, so the first screen already uses them. */
async function start() {
  // One storage connection for settings and presets.
  let storage: Promise<StorageApi> | undefined;
  // Stored settings are brought up to the current schema version first (SPEC §13 D8).
  const open = () =>
    (storage ??= openStorage().then(async (st) => {
      await migrateStoredSettings(st).catch((e: unknown) =>
        console.warn('Stored settings could not be migrated.', e),
      );
      return st;
    }));
  const warn = (error: unknown) => console.warn('Storage unavailable; data is not saved.', error);
  const settings = await openAppSettings(open, warn);
  const presets = await openAppPresets(open, settings, warn);
  // Backup needs the storage itself; without it the backup button is not shown.
  const backupStorage = await open().catch(() => undefined);
  // The data space default depends on the quota the browser reports at start (SPEC §13 D12).
  const storageQuota = (await backupStorage?.estimate())?.quota;
  // The settings history needs the same storage; without it the settings file button is hidden.
  const history = backupStorage
    ? await openHistory(backupStorage, settings, presets).catch(() => undefined)
    : undefined;
  mount(App, {
    target: root,
    props: { settings, presets, storage: backupStorage, storageQuota, history },
  });
}

void start();

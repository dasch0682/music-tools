import {
  entryKey,
  isEntry,
  slotScope,
  toStored,
  type SettingEntry,
  type StoredSetting,
} from '../settings';
import type { StorageApi, StorageOp, StoredItem } from '../storage';
import { migrateEntries } from './migrations';
import { SETTINGS_SCHEMA_VERSION, isSchemaVersion } from './version';

/**
 * Id of the item in the `settings` store that records which settings schema version the stored
 * settings follow. It is not a setting (`openSettings` skips it). Missing = stored before this
 * record existed: treated as version 0, which is safe because steps 0 -> 5 only add settings.
 */
export const STORED_SCHEMA_ID = '#schema';

interface SchemaRecord extends StoredItem {
  schemaVersion: number;
}

/**
 * Bring the settings stored on this device up to the current schema version (SPEC §13 D8), so
 * renamed or reinterpreted settings (e.g. D16 languages, v6) keep their values after an app
 * update. Runs once at start, before the settings are opened; one atomic write. Settings stored
 * by a newer app are left untouched. Returns the version the stored settings had.
 */
export async function migrateStoredSettings(
  storage: StorageApi,
  current: number = SETTINGS_SCHEMA_VERSION,
): Promise<number> {
  const items = await storage.list<StoredItem>('settings');
  const record = items.find((i) => i.id === STORED_SCHEMA_ID) as SchemaRecord | undefined;
  const from = isSchemaVersion(record?.schemaVersion) ? record.schemaVersion : 0;
  if (from >= current && record) return from;
  const stamp: SchemaRecord = { id: STORED_SCHEMA_ID, schemaVersion: current };
  if (from >= current) {
    await storage.put('settings', stamp);
    return from;
  }
  const stored = items.filter(
    (i): i is StoredSetting => i.id !== STORED_SCHEMA_ID && isEntry((i as StoredSetting).entry),
  );
  const entries: SettingEntry[] = stored.map((i) => (i as StoredSetting).entry);
  const migrated = migrateEntries(entries, from, current).flatMap((e) => {
    const slot = slotScope(e.level, e.scope);
    return slot ? [{ ...e, scope: slot }] : [];
  });
  const keep = new Set(migrated.map((e) => entryKey(e)));
  const ops: StorageOp[] = [
    ...stored
      .filter((i) => !keep.has(i.id))
      .map((i): StorageOp => ({ op: 'delete', store: 'settings', id: i.id })),
    ...migrated.map((e): StorageOp => ({ op: 'put', store: 'settings', item: toStored(e) })),
    { op: 'put', store: 'settings', item: stamp },
  ];
  await storage.bulk(ops);
  return from;
}

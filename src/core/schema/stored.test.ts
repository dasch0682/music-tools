import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { openSettings, toStored, type SettingDef } from '../settings';
import { createStubStorage, openStorage, type StoredItem } from '../storage';
import { enabledLanguagesSetting, language } from '../i18n';
import { STORED_SCHEMA_ID, migrateStoredSettings } from './stored';
import { SETTINGS_SCHEMA_VERSION } from './version';

const app = (id: string, value: never) => toStored({ id, level: 'app', scope: {}, value });
const record = async (st: ReturnType<typeof createStubStorage>) =>
  (await st.get<StoredItem & { schemaVersion?: number }>('settings', STORED_SCHEMA_ID))
    ?.schemaVersion;

describe('stored settings migration (SPEC §13 D8)', () => {
  it('migrates settings stored before the record existed (D16 languages) and stamps them', async () => {
    const st = createStubStorage();
    await st.put('settings', app('core.language', 'es' as never));
    await st.put('settings', app('core.language.extra', ['fr'] as never));
    await st.put('settings', app('core.theme', 'dark' as never));
    expect(await migrateStoredSettings(st)).toBe(0);
    expect(await record(st)).toBe(SETTINGS_SCHEMA_VERSION);
    const s = await openSettings(st);
    s.register(language as SettingDef);
    s.register(enabledLanguagesSetting as SettingDef);
    expect(s.get(language)).toBe('es');
    expect(s.get(enabledLanguagesSetting)).toEqual(['es', 'fr']);
    expect(s.entries({ id: 'core.language.extra' })).toEqual([]);
    expect(s.entries({ id: 'core.theme' })).toHaveLength(1);
  });

  it('does nothing when already current', async () => {
    const st = createStubStorage();
    await st.put('settings', {
      id: STORED_SCHEMA_ID,
      schemaVersion: SETTINGS_SCHEMA_VERSION,
    } as never);
    await st.put('settings', app('core.language.extra', ['fr'] as never));
    expect(await migrateStoredSettings(st)).toBe(SETTINGS_SCHEMA_VERSION);
    expect(
      await st.get('settings', JSON.stringify(['core.language.extra', 'app', null, null, null])),
    ).toBeDefined();
  });

  it('leaves settings stored by a newer app untouched', async () => {
    const st = createStubStorage();
    await st.put('settings', {
      id: STORED_SCHEMA_ID,
      schemaVersion: SETTINGS_SCHEMA_VERSION + 1,
    } as never);
    await st.put('settings', app('core.language.extra', ['fr'] as never));
    expect(await migrateStoredSettings(st)).toBe(SETTINGS_SCHEMA_VERSION + 1);
    expect(await record(st)).toBe(SETTINGS_SCHEMA_VERSION + 1);
    expect((await st.list('settings')).length).toBe(2);
  });

  it('a fresh install only gets the record', async () => {
    const st = createStubStorage();
    await migrateStoredSettings(st);
    expect((await st.list('settings')).map((i) => i.id)).toEqual([STORED_SCHEMA_ID]);
  });

  it('the record is not read as a setting', async () => {
    const st = createStubStorage();
    await migrateStoredSettings(st);
    expect((await openSettings(st)).entries()).toEqual([]);
  });

  it('works on IndexedDB and survives reopening (app update on a device)', async () => {
    const deps = { indexedDB: new IDBFactory() };
    const before = await openStorage(deps);
    await before.put('settings', app('core.language', 'fr' as never));
    await before.put('settings', app('core.language.extra', ['es', 'en'] as never));
    await migrateStoredSettings(await openStorage(deps));
    const s = await openSettings(await openStorage(deps));
    s.register(language as SettingDef);
    s.register(enabledLanguagesSetting as SettingDef);
    expect(s.get(enabledLanguagesSetting)).toEqual(['fr', 'en', 'es']);
    expect(await migrateStoredSettings(await openStorage(deps))).toBe(SETTINGS_SCHEMA_VERSION);
  });
});

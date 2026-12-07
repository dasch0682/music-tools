import { describe, expect, it } from 'vitest';
import { openSettings } from '../settings';
import { MB } from './data';
import { connectDataLimits, defaultMaxDataMb, maxDataMbSetting, maxFileMb } from './settings';
import { createStubStorage } from './stub';

describe('data settings (D12, D14)', () => {
  it('space default: the smaller of 1 GB and 50 % of the reported quota', () => {
    expect(defaultMaxDataMb(undefined)).toBe(1024);
    expect(defaultMaxDataMb(0)).toBe(1024);
    expect(defaultMaxDataMb(10_000 * MB)).toBe(1024);
    expect(defaultMaxDataMb(2048 * MB)).toBe(1024);
    expect(defaultMaxDataMb(1000 * MB)).toBe(500);
    expect(defaultMaxDataMb(3 * MB)).toBe(1);
    expect(defaultMaxDataMb(1)).toBe(1); // never 0
    expect(maxDataMbSetting(600 * MB)).toMatchObject({
      id: 'core.storage.maxDataMb',
      default: 300,
      levels: ['app'],
      min: 1,
    });
  });

  it('per-file default is 5 MB, app level, editable', () => {
    expect(maxFileMb).toMatchObject({
      id: 'core.storage.maxFileMb',
      default: 5,
      levels: ['app'],
      min: 1,
    });
  });

  it('resolve through the cascade and drive the storage limits', async () => {
    const storage = createStubStorage();
    const settings = await openSettings(createStubStorage());
    const stop = connectDataLimits(settings, storage, 400 * MB);
    expect(settings.get<number>('core.storage.maxDataMb')).toBe(200);
    expect(settings.source('core.storage.maxDataMb')).toBe('default');
    expect(settings.get<number>('core.storage.maxFileMb')).toBe(5);
    expect(storage.dataLimits()).toEqual({ maxDataBytes: 200 * MB, maxFileBytes: 5 * MB });

    await settings.set<number>('core.storage.maxDataMb', 'app', 50);
    await settings.set<number>('core.storage.maxFileMb', 'app', 2);
    expect(storage.dataLimits()).toEqual({ maxDataBytes: 50 * MB, maxFileBytes: 2 * MB });
    // Only the app level is allowed.
    expect(() => settings.set('core.storage.maxFileMb', 'preset', 3, { preset: 'p' })).toThrow();
    expect(() => settings.set('core.storage.maxFileMb', 'app', 0)).toThrow();

    stop();
    await settings.set<number>('core.storage.maxFileMb', 'app', 9);
    expect(storage.dataLimits().maxFileBytes).toBe(2 * MB);
  });

  it('a value the user set survives a new default (the default follows the device)', async () => {
    const backing = createStubStorage();
    const s1 = await openSettings(backing);
    connectDataLimits(s1, undefined, 400 * MB);
    await s1.set<number>('core.storage.maxDataMb', 'app', 77);
    const s2 = await openSettings(backing);
    connectDataLimits(s2, undefined, 4000 * MB);
    expect(s2.get<number>('core.storage.maxDataMb')).toBe(77);
  });
});

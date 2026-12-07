import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createPresets, openPresets } from '../presets';
import { openSettings } from '../settings';
import { createStubStorage, openStorage, type StorageApi } from '../storage';
import { backupFileName, createBackup, readBackup, restoreBackup } from './backup';
import { BackupError, BACKUP_PARTS } from './types';

const text = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });

/** Content ids of the two audio files of `filled`. */
const ids: { a1: string; a2: string } = { a1: '', a2: '' };

async function filled(st: StorageApi = createStubStorage()) {
  await st.put('settings', { id: 's1', value: 7 } as never);
  await st.put('presets', { id: 'p1', name: 'Warm-up', order: 0, toolIds: ['tuner'] } as never);
  await st.put('takes', { id: 't1', pieceId: 'piece1' });
  await st.put('tracks', { id: 'k1' });
  ids.a1 = await st.finalId(await st.putData(new Blob(['hello'], { type: 'audio/webm' })));
  ids.a2 = await st.finalId(await st.putData(new Blob(['world!'], { type: 'audio/ogg' })));
  return st;
}

describe('backup file', () => {
  it('names the file by date', () => {
    expect(backupFileName(new Date('2026-12-06T10:00:00Z'))).toBe(
      'mustrain-2026-12-06.mustrain-backup',
    );
  });

  it('holds every store and all audio, and reads back', async () => {
    const file = await createBackup(await filled(), new Date('2026-12-06T10:00:00Z'));
    const backup = await readBackup(file);
    expect(backup.info).toMatchObject({
      createdAt: '2026-12-06T10:00:00.000Z',
      counts: { settings: 1, presets: 1, takes: 1, tracks: 1, audio: 2 },
      audioBytes: 11,
    });
    expect(backup.items.takes).toEqual([{ id: 't1', pieceId: 'piece1' }]);
    const a1 = backup.audio.find((a) => a.id === ids.a1);
    expect(a1?.meta).toEqual({ mimeType: 'audio/webm', size: 5 });
    expect(a1 && (await text(a1.blob))).toBe('hello');
    const a2 = backup.audio.find((a) => a.id === ids.a2);
    expect(a2 && (await text(a2.blob))).toBe('world!');
  });

  it('works with an empty app', async () => {
    const backup = await readBackup(await createBackup(createStubStorage()));
    expect(Object.values(backup.info.counts).every((n) => n === 0)).toBe(true);
  });

  it('rejects files that are not backups, cut off, or from a newer app', async () => {
    const good = await createBackup(await filled());
    const code = async (b: Blob) => {
      try {
        await readBackup(b);
      } catch (e) {
        return e instanceof BackupError ? e.code : 'other';
      }
      return 'ok';
    };
    expect(await code(new Blob(['{"app":"mustrain"}']))).toBe('format');
    expect(await code(new Blob([]))).toBe('format');
    expect(await code(good.slice(0, 40))).toBe('format');
    expect(await code(good.slice(0, good.size - 3))).toBe('format');

    // A header with a newer version number.
    const header = JSON.stringify({ app: 'mustrain-backup', v: 99 });
    const bytes = new TextEncoder().encode(header);
    const prefix = new Uint8Array(12);
    prefix.set(new TextEncoder().encode('MUSTBAK\n'));
    new DataView(prefix.buffer).setUint32(8, bytes.length);
    expect(await code(new Blob([prefix, bytes]))).toBe('version');
  });
});

describe('restore', () => {
  it('moves everything to another device (a new database)', async () => {
    // fake-indexeddb cannot clone jsdom Blobs, so the audio part is moved between stubs.
    const phone = createStubStorage();
    await filled(phone);
    const tablet = createStubStorage();
    await restoreBackup(tablet, await readBackup(await createBackup(phone)), BACKUP_PARTS);
    for (const store of ['settings', 'presets', 'takes', 'tracks'] as const) {
      expect(await tablet.list(store)).toEqual(await phone.list(store));
    }
    // Same bytes give the same content ids on the other device.
    expect((await tablet.listData()).map((d) => d.id).sort()).toEqual([ids.a1, ids.a2].sort());
    const got = await tablet.getData(ids.a1);
    expect(got && (await text(got.blob))).toBe('hello');
    expect(got?.info.mimeType).toBe('audio/webm');
  });

  it('moves items through IndexedDB databases', async () => {
    const phone = await openStorage({ indexedDB: new IDBFactory() });
    await phone.put('takes', { id: 't1', pieceId: 'piece1' });
    await phone.put('tracks', { id: 'k1' });
    const tablet = await openStorage({ indexedDB: new IDBFactory() });
    await restoreBackup(tablet, await readBackup(await createBackup(phone)), BACKUP_PARTS);
    expect(await tablet.list('takes')).toEqual([{ id: 't1', pieceId: 'piece1' }]);
    expect(await tablet.list('tracks')).toEqual([{ id: 'k1' }]);
  });

  it('settings and presets are usable by their engines after a restore', async () => {
    const phone = await openStorage({ indexedDB: new IDBFactory() });
    const settingsA = await openSettings(phone);
    const presetsA = createPresets({ settings: settingsA, storage: phone });
    await presetsA.saveAs({ name: 'Warm-up', toolIds: ['tuner'], source: { kind: 'all' } });
    const tablet = await openStorage({ indexedDB: new IDBFactory() });
    await restoreBackup(tablet, await readBackup(await createBackup(phone)), BACKUP_PARTS);
    const presetsB = await openPresets(tablet, await openSettings(tablet));
    expect(presetsB.list().map((p) => p.name)).toEqual(['Warm-up']);
  });

  it('restores only the chosen parts; audio is only added, never deleted (D9)', async () => {
    const file = await createBackup(await filled());
    const target = createStubStorage();
    await target.put('presets', { id: 'old', name: 'Old', order: 0, toolIds: [] } as never);
    await target.put('takes', { id: 'keep-me' });
    const mine = await target.finalId(await target.putData(new Blob(['x'])));
    await restoreBackup(target, await readBackup(file), ['presets']);
    expect((await target.list('presets')).map((p) => p.id)).toEqual(['p1']);
    expect((await target.list('takes')).map((p) => p.id)).toEqual(['keep-me']);
    expect(await target.list('settings')).toEqual([]);
    expect((await target.listData()).map((b) => b.id)).toEqual([mine]);

    await restoreBackup(target, await readBackup(file), ['audio']);
    expect((await target.listData()).map((b) => b.id).sort()).toEqual(
      [ids.a1, ids.a2, mine].sort(),
    );
    expect((await target.list('takes')).map((p) => p.id)).toEqual(['keep-me']);
    // Restoring the same audio again stores nothing twice.
    await restoreBackup(target, await readBackup(file), ['audio']);
    expect(await target.listData()).toHaveLength(3);
  });

  it('fails with a save error when the data limits refuse the audio', async () => {
    const file = await createBackup(await filled());
    const target = createStubStorage();
    target.setDataLimits({ maxDataBytes: 6 });
    await expect(restoreBackup(target, await readBackup(file), ['audio'])).rejects.toMatchObject({
      code: 'save',
    });
  });

  it('leaves items unchanged when the atomic write fails', async () => {
    const file = await createBackup(await filled());
    const target = createStubStorage();
    await target.put('presets', { id: 'old', name: 'Old', order: 0, toolIds: [] } as never);
    target.bulk = async () => {
      throw new Error('quota');
    };
    await expect(restoreBackup(target, await readBackup(file), BACKUP_PARTS)).rejects.toMatchObject(
      { code: 'save' },
    );
    expect((await target.list('presets')).map((p) => p.id)).toEqual(['old']);
  });
});

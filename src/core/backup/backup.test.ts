import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createStubStorage, openStorage, type StorageApi } from '../storage';
import { backupFileName, createBackup, readBackup, restoreBackup } from './backup';
import { BackupError, BACKUP_PARTS, BACKUP_VERSION } from './types';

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

  it('holds the data stores and all audio, and reads back', async () => {
    const file = await createBackup(await filled(), new Date('2026-12-06T10:00:00Z'));
    const backup = await readBackup(file);
    expect(backup.info).toMatchObject({
      createdAt: '2026-12-06T10:00:00.000Z',
      counts: { takes: 1, tracks: 1, audio: 2 },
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
    for (const store of ['takes', 'tracks'] as const) {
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

  it('never holds or touches settings, presets or history (SPEC §13 D8)', async () => {
    const phone = await filled();
    await phone.put('settings', { id: 's1', value: 7 } as never);
    await phone.put('presets', { id: 'p1', name: 'A', order: 0, toolIds: [] } as never);
    await phone.put('history', { id: 'h1' });
    const file = await createBackup(phone);
    const text0 = await text(file.slice(0, 2000));
    expect(text0).not.toContain('"settings"');
    expect(text0).not.toContain('"presets"');
    expect(text0).not.toContain('"history"');
    const backup = await readBackup(file);
    expect(Object.keys(backup.items).sort()).toEqual(['takes', 'tracks']);

    const target = createStubStorage();
    await target.put('settings', { id: 'mine', value: 1 } as never);
    await target.put('presets', { id: 'p9', name: 'Mine', order: 0, toolIds: [] } as never);
    await restoreBackup(target, backup, BACKUP_PARTS);
    expect((await target.list('settings')).map((i) => i.id)).toEqual(['mine']);
    expect((await target.list('presets')).map((i) => i.id)).toEqual(['p9']);
  });

  it('reads a file made before T27 (with settings and presets) and ignores those parts', async () => {
    const header = JSON.stringify({
      app: 'mustrain-backup',
      v: 1,
      createdAt: '2026-12-06T10:00:00.000Z',
      schemaVersion: 2,
      items: {
        settings: [{ id: 's1' }],
        presets: [{ id: 'p1' }],
        takes: [{ id: 't1' }],
        tracks: [],
      },
      audio: [],
    });
    const bytes = new TextEncoder().encode(header);
    const prefix = new Uint8Array(12);
    prefix.set(new TextEncoder().encode('MUSTBAK\n'));
    new DataView(prefix.buffer).setUint32(8, bytes.length);
    const backup = await readBackup(new Blob([prefix, bytes]));
    expect(backup.info.counts).toEqual({ takes: 1, tracks: 0, audio: 0 });
    expect(Object.keys(backup.items).sort()).toEqual(['takes', 'tracks']);
  });

  it('only adds missing ids: never deletes, replaces or changes existing ids (D8, D9)', async () => {
    const file = await createBackup(await filled());
    const target = createStubStorage();
    // Same ids as in the file but other content, plus items the file does not hold.
    await target.put('tracks', { id: 'k1', name: 'mine' } as never);
    await target.put('tracks', { id: 'old' });
    await target.put('takes', { id: 'keep-me' });
    const mine = await target.finalId(await target.putData(new Blob(['x'])));
    const result = await restoreBackup(target, await readBackup(file), BACKUP_PARTS);
    expect(result.added).toEqual({ takes: 1, tracks: 0, audio: 2 });
    expect(result.skipped).toEqual({ takes: 0, tracks: 1, audio: 0 });
    expect(await target.get('tracks', 'k1')).toEqual({ id: 'k1', name: 'mine' });
    expect((await target.list('tracks')).map((p) => p.id).sort()).toEqual(['k1', 'old']);
    expect((await target.list('takes')).map((p) => p.id).sort()).toEqual(['keep-me', 't1']);
    expect((await target.listData()).map((b) => b.id).sort()).toEqual(
      [ids.a1, ids.a2, mine].sort(),
    );
  });

  it('restores only the chosen parts', async () => {
    const file = await createBackup(await filled());
    const target = createStubStorage();
    await target.put('takes', { id: 'keep-me' });
    await restoreBackup(target, await readBackup(file), ['tracks']);
    expect((await target.list('tracks')).map((p) => p.id)).toEqual(['k1']);
    expect((await target.list('takes')).map((p) => p.id)).toEqual(['keep-me']);
    expect(await target.listData()).toEqual([]);

    const r = await restoreBackup(target, await readBackup(file), ['audio']);
    expect(r.added.audio).toBe(2);
    expect((await target.list('takes')).map((p) => p.id)).toEqual(['keep-me']);
    // Restoring the same file again adds nothing and stores nothing twice.
    const again = await restoreBackup(target, await readBackup(file), BACKUP_PARTS);
    expect(again.added).toEqual({ takes: 1, tracks: 0, audio: 0 });
    expect(again.skipped).toEqual({ takes: 0, tracks: 1, audio: 2 });
    const third = await restoreBackup(target, await readBackup(file), BACKUP_PARTS);
    expect(third.added).toEqual({ takes: 0, tracks: 0, audio: 0 });
    expect(await target.listData()).toHaveLength(2);
  });

  it('adds nothing twice when the file lists an id twice', async () => {
    const st = createStubStorage();
    const header = JSON.stringify({
      app: 'mustrain-backup',
      v: 1,
      createdAt: '2026-12-06T10:00:00.000Z',
      schemaVersion: 2,
      items: {
        takes: [
          { id: 'a', n: 1 },
          { id: 'a', n: 2 },
        ],
        tracks: [],
      },
      audio: [],
    });
    const bytes = new TextEncoder().encode(header);
    const prefix = new Uint8Array(12);
    prefix.set(new TextEncoder().encode('MUSTBAK\n'));
    new DataView(prefix.buffer).setUint32(8, bytes.length);
    const r = await restoreBackup(st, await readBackup(new Blob([prefix, bytes])), ['takes']);
    expect(r.added.takes).toBe(1);
    expect(await st.get('takes', 'a')).toEqual({ id: 'a', n: 1 });
  });

  it('never changes any setting, preset or history entry, and takes no snapshot', async () => {
    const file = await createBackup(await filled());
    const target = createStubStorage();
    await target.put('settings', { id: 'mine', value: 1 } as never);
    await target.put('presets', { id: 'p9', name: 'Mine' } as never);
    await target.put('history', { id: 'h1' });
    const snap = async () =>
      JSON.stringify(
        await Promise.all(['settings', 'presets', 'history'].map((s) => target.list(s as never))),
      );
    const before = await snap();
    await restoreBackup(target, await readBackup(file), BACKUP_PARTS);
    expect(await snap()).toBe(before);
  });

  it('refuses a file from a newer format outright, writing nothing', async () => {
    const target = createStubStorage();
    const header = new TextEncoder().encode(
      JSON.stringify({ app: 'mustrain-backup', v: BACKUP_VERSION + 1, items: {}, audio: [] }),
    );
    const prefix = new Uint8Array(12);
    prefix.set(new TextEncoder().encode('MUSTBAK\n'));
    new DataView(prefix.buffer).setUint32(8, header.length);
    await expect(readBackup(new Blob([prefix, header]))).rejects.toMatchObject({
      code: 'version',
    });
    expect(await target.listData()).toEqual([]);
  });

  it('the file has a plain format number and is never a link', async () => {
    const file = await createBackup(await filled());
    const head = await text(file.slice(0, 200));
    expect(head).toContain(`"v":${BACKUP_VERSION}`);
    expect(head).not.toMatch(/https?:|#/);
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
    await target.put('tracks', { id: 'old' });
    target.bulk = async () => {
      throw new Error('quota');
    };
    await expect(restoreBackup(target, await readBackup(file), BACKUP_PARTS)).rejects.toMatchObject(
      { code: 'save' },
    );
    expect((await target.list('tracks')).map((p) => p.id)).toEqual(['old']);
  });
});

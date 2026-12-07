import { Blob as NodeBlob } from 'node:buffer';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { hashChunked, isContentId, type Hasher } from './contentId';
import { MIGRATIONS, openStorage, setMigrationClock, type Migration } from './idb';

const fresh = () => ({ indexedDB: new IDBFactory() });
// fake-indexeddb clones Node Blobs (not jsdom ones).
const nodeBlob = (text: string, type = '') => new NodeBlob([text], { type }) as unknown as Blob;

/** Write T05-layout (v1) blob records straight into a v1 database. */
async function v1WithBlobs(factory: IDBFactory, blobs: Array<{ id: string; blob: Blob }>) {
  const v1 = await openStorage({ indexedDB: factory, migrations: MIGRATIONS.slice(0, 1) });
  expect(v1.schemaVersion).toBe(1);
  await v1.put('takes', { id: 'old-take', audioId: 'rec-1' } as never);
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = factory.open('mustrain', 1);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const tx = db.transaction('blobs', 'readwrite');
  for (const b of blobs) {
    tx.objectStore('blobs').put({
      id: b.id,
      blob: b.blob,
      meta: { mimeType: 'audio/webm', size: b.blob.size },
    });
  }
  await new Promise((r) => (tx.oncomplete = r));
  db.close();
}

describe('IndexedDB storage (fake-indexeddb)', () => {
  it('creates the schema at the latest version', async () => {
    const st = await openStorage(fresh());
    expect(st.schemaVersion).toBe(3);
  });

  it('upgrades T05 audio blobs to content ids through the layout version (v1 → v2)', async () => {
    const factory = new IDBFactory();
    await v1WithBlobs(factory, [
      { id: 'rec-1', blob: nodeBlob('first recording') },
      { id: 'rec-2', blob: nodeBlob('first recording') }, // same bytes: stored once afterwards
      { id: 'rec-3', blob: nodeBlob('another one') },
    ]);
    setMigrationClock(() => 42);
    const st = await openStorage({ indexedDB: factory });
    setMigrationClock(Date.now);
    expect(st.schemaVersion).toBe(3);
    await st.whenSettled();
    const all = await st.listData();
    expect(all).toHaveLength(2);
    expect(all.every((d) => isContentId(d.id) && !d.temporary)).toBe(true);
    const first = await hashChunked(nodeBlob('first recording'));
    expect(await st.finalId('rec-1')).toBe(first);
    expect(await st.finalId('rec-2')).toBe(first);
    expect(await (await st.getData('rec-3'))?.blob.text()).toBe('another one');
    expect(await st.dataInfo('rec-1')).toMatchObject({ mimeType: 'audio/webm', unusedSince: 42 });
    // Items are kept as they were.
    expect(await st.get('takes', 'old-take')).toEqual({ id: 'old-take', audioId: 'rec-1' });
  });

  it('finishes reconciling temporary data left from an earlier session', async () => {
    const factory = new IDBFactory();
    const never: Hasher = () => new Promise(() => undefined); // the app closed while hashing
    const first = await openStorage({ indexedDB: factory, hasher: never });
    const tmp = await first.putData(nodeBlob('unfinished'));
    await first.put('takes', { id: 't1', dataRefs: { audio: tmp } });
    const second = await openStorage({ indexedDB: factory });
    await second.whenSettled();
    const fin = await hashChunked(nodeBlob('unfinished'));
    expect((await second.listData()).map((d) => d.id)).toEqual([fin]);
    expect((await second.get('takes', 't1'))?.dataRefs).toEqual({ audio: fin });
    expect(await second.finalId(tmp)).toBe(fin);
  });

  it('persists data, pointers and aliases across reopening', async () => {
    const factory = new IDBFactory();
    const a = await openStorage({ indexedDB: factory });
    const tmp = await a.putData(nodeBlob('kept', 'audio/ogg'));
    const fin = await a.finalId(tmp);
    await a.put('tracks', { id: 'k1', dataRefs: { audio: fin } });
    const b = await openStorage({ indexedDB: factory });
    expect(await b.dataInfo(tmp)).toMatchObject({ id: fin, used: true, mimeType: 'audio/ogg' });
    expect(await b.pointersTo(fin)).toEqual([{ store: 'tracks', itemId: 'k1', slot: 'audio' }]);
  });

  it('stores, lists, filters by pieceId and deletes items', async () => {
    const st = await openStorage(fresh());
    await st.put('takes', { id: 't1', pieceId: 'p1' });
    await st.put('takes', { id: 't2' });
    expect(await st.get('takes', 't1')).toEqual({ id: 't1', pieceId: 'p1' });
    expect(await st.list('takes')).toHaveLength(2);
    expect((await st.list('takes', { pieceId: 'p1' })).map((i) => i.id)).toEqual(['t1']);
    await st.delete('takes', 't1');
    expect(await st.get('takes', 't1')).toBeUndefined();
  });

  it('persists across reopening the database', async () => {
    const deps = fresh();
    await (await openStorage(deps)).put('settings', { id: 's1', value: 3 } as never);
    const again = await openStorage(deps);
    expect(await again.get('settings', 's1')).toEqual({ id: 's1', value: 3 });
  });

  it('applies bulk writes across stores', async () => {
    const st = await openStorage(fresh());
    await st.put('tracks', { id: 'x' });
    await st.bulk([
      { op: 'put', store: 'presets', item: { id: 'a' } },
      { op: 'put', store: 'settings', item: { id: 'b' } },
      { op: 'delete', store: 'tracks', id: 'x' },
    ]);
    expect(await st.get('presets', 'a')).toBeDefined();
    expect(await st.get('settings', 'b')).toBeDefined();
    expect(await st.get('tracks', 'x')).toBeUndefined();
  });

  it('bulk is all or none', async () => {
    const st = await openStorage(fresh());
    const bad = { id: 'bad', f: () => 1 } as never; // functions cannot be cloned
    await expect(
      st.bulk([
        { op: 'put', store: 'presets', item: { id: 'ok' } },
        { op: 'put', store: 'presets', item: bad },
      ]),
    ).rejects.toThrow();
    expect(await st.list('presets')).toEqual([]);
  });

  it('runs migrations in order and keeps data when upgrading', async () => {
    const deps = fresh();
    const v1: Migration = (db) => void db.createObjectStore('settings', { keyPath: 'id' });
    const seen: number[] = [];
    const v2: Migration = (_db, tx) => {
      seen.push(2);
      tx.objectStore('settings').put({ id: 'migrated' });
    };
    const first = await openStorage({ ...deps, migrations: [v1] });
    expect(first.schemaVersion).toBe(1);
    await first.put('settings', { id: 'old' });
    // Close by opening the same name at a higher version via a new layer.
    const second = await openStorage({ ...deps, migrations: [v1, v2] });
    expect(second.schemaVersion).toBe(2);
    expect(seen).toEqual([2]);
    expect((await second.list('settings')).map((i) => i.id).sort()).toEqual(['migrated', 'old']);
  });

  it('adds the settings history store without touching what is stored (v2 → v3, T27)', async () => {
    const factory = new IDBFactory();
    const v2 = await openStorage({ indexedDB: factory, migrations: MIGRATIONS.slice(0, 2) });
    expect(v2.schemaVersion).toBe(2);
    await v2.put('settings', { id: 's1' });
    await v2.put('presets', { id: 'p1' });
    await v2.put('takes', { id: 't1' });
    // Opening with the history store missing cannot work: it does not exist yet at v2.
    await expect(v2.put('history', { id: 'h1' })).rejects.toBeDefined();

    const v3 = await openStorage({ indexedDB: factory });
    expect(v3.schemaVersion).toBe(3);
    expect((await v3.list('settings')).map((i) => i.id)).toEqual(['s1']);
    expect((await v3.list('presets')).map((i) => i.id)).toEqual(['p1']);
    expect((await v3.list('takes')).map((i) => i.id)).toEqual(['t1']);
    expect(await v3.list('history')).toEqual([]);
    await v3.put('history', { id: 'h1' });
    expect((await v3.list('history')).map((i) => i.id)).toEqual(['h1']);
  });

  it('keeps history out of the data space (SPEC §13 D11)', async () => {
    const st = await openStorage(fresh());
    const before = await st.dataSpace();
    await st.put('history', { id: 'h1', entries: new Array(500).fill({ id: 'x' }) } as never);
    expect(await st.dataSpace()).toEqual(before);
    expect(await st.listData()).toEqual([]);
  });

  it('requests persistent storage and reports quota/usage', async () => {
    const calls: string[] = [];
    const st = await openStorage({
      ...fresh(),
      storageManager: {
        persist: async () => (calls.push('persist'), true),
        estimate: async () => ({ usage: 10, quota: 100 }),
      },
    });
    expect(await st.requestPersistent()).toBe(true);
    expect(calls).toEqual(['persist']);
    expect(await st.estimate()).toEqual({ usage: 10, quota: 100 });
  });

  it('degrades when the storage manager is missing or throws', async () => {
    const none = await openStorage(fresh());
    expect(await none.requestPersistent()).toBe(false);
    expect(await none.estimate()).toEqual({});
    const bad = await openStorage({
      ...fresh(),
      storageManager: {
        persist: async () => Promise.reject(new Error('x')),
        estimate: async () => Promise.reject(new Error('x')),
      },
    });
    expect(await bad.requestPersistent()).toBe(false);
    expect(await bad.estimate()).toEqual({});
  });
});

import { Blob as NodeBlob } from 'node:buffer';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { MIGRATIONS, openStorage, setMigrationClock, type Migration } from './idb';

const fresh = () => ({ indexedDB: new IDBFactory() });
// fake-indexeddb clones Node Blobs (not jsdom ones).
const nodeBlob = (text: string, type = '') => new NodeBlob([text], { type }) as unknown as Blob;

/** Write T05-layout (v1) blob records straight into a v1 database. */
async function v1WithBlobs(factory: IDBFactory, blobs: Array<{ id: string; blob: Blob }>) {
  const v1 = await openStorage({ indexedDB: factory, migrations: MIGRATIONS.slice(0, 1) });
  expect(v1.schemaVersion).toBe(1);
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = factory.open('mustrain', 1);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const tx = db.transaction(['blobs', 'takes'], 'readwrite');
  tx.objectStore('takes').put({ id: 'old-take', audioId: 'rec-1' });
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

  it('keeps T05 audio blobs and old items through the layout upgrades (v1 → v3)', async () => {
    const factory = new IDBFactory();
    await v1WithBlobs(factory, [{ id: 'rec-1', blob: nodeBlob('first recording') }]);
    setMigrationClock(() => 42);
    const st = await openStorage({ indexedDB: factory });
    setMigrationClock(Date.now);
    expect(st.schemaVersion).toBe(3);
    // Nothing reads them since D30, but the bytes and the old take are still there.
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = factory.open('mustrain');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const tx = db.transaction(['data', 'dataBytes', 'takes']);
    const get = <T>(store: string, key: string) =>
      new Promise<T>((resolve) => {
        const r = tx.objectStore(store).get(key);
        r.onsuccess = () => resolve(r.result as T);
      });
    expect(await get('data', 'rec-1')).toMatchObject({ mimeType: 'audio/webm', unusedSince: 42 });
    expect(await get<{ blob: Blob }>('dataBytes', 'legacy-rec-1')).toBeDefined();
    expect(await get('takes', 'old-take')).toEqual({ id: 'old-take', audioId: 'rec-1' });
    db.close();
  });

  it('stores, lists, filters by pieceId and deletes items', async () => {
    const st = await openStorage(fresh());
    await st.put('settings', { id: 't1', pieceId: 'p1' });
    await st.put('settings', { id: 't2' });
    expect(await st.get('settings', 't1')).toEqual({ id: 't1', pieceId: 'p1' });
    expect(await st.list('settings')).toHaveLength(2);
    expect((await st.list('settings', { pieceId: 'p1' })).map((i) => i.id)).toEqual(['t1']);
    await st.delete('settings', 't1');
    expect(await st.get('settings', 't1')).toBeUndefined();
  });

  it('persists across reopening the database', async () => {
    const deps = fresh();
    await (await openStorage(deps)).put('settings', { id: 's1', value: 3 } as never);
    const again = await openStorage(deps);
    expect(await again.get('settings', 's1')).toEqual({ id: 's1', value: 3 });
  });

  it('applies bulk writes across stores', async () => {
    const st = await openStorage(fresh());
    await st.put('history', { id: 'x' });
    await st.bulk([
      { op: 'put', store: 'presets', item: { id: 'a' } },
      { op: 'put', store: 'settings', item: { id: 'b' } },
      { op: 'delete', store: 'history', id: 'x' },
    ]);
    expect(await st.get('presets', 'a')).toBeDefined();
    expect(await st.get('settings', 'b')).toBeDefined();
    expect(await st.get('history', 'x')).toBeUndefined();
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
    // Opening with the history store missing cannot work: it does not exist yet at v2.
    await expect(v2.put('history', { id: 'h1' })).rejects.toBeDefined();

    const v3 = await openStorage({ indexedDB: factory });
    expect(v3.schemaVersion).toBe(3);
    expect((await v3.list('settings')).map((i) => i.id)).toEqual(['s1']);
    expect((await v3.list('presets')).map((i) => i.id)).toEqual(['p1']);
    expect(await v3.list('history')).toEqual([]);
    await v3.put('history', { id: 'h1' });
    expect((await v3.list('history')).map((i) => i.id)).toEqual(['h1']);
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

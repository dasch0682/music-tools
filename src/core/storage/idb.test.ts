import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { openStorage, type Migration } from './idb';

const fresh = () => ({ indexedDB: new IDBFactory() });

describe('IndexedDB storage (fake-indexeddb)', () => {
  it('creates the schema at the latest version', async () => {
    const st = await openStorage(fresh());
    expect(st.schemaVersion).toBe(1);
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

  it('stores blobs with meta and optional pieceId', async () => {
    const st = await openStorage(fresh());
    await st.putBlob('b1', new Blob(['abcd'], { type: 'audio/webm' }), { pieceId: 'p1' });
    await st.putBlob('b2', new Blob(['xy'], { type: 'audio/mp4' }));
    const got = await st.getBlob('b1');
    expect(got?.meta).toEqual({ mimeType: 'audio/webm', size: 4, pieceId: 'p1' });
    expect(got?.blob).toBeDefined(); // fake clones jsdom Blobs lossy; real browsers clone natively
    expect((await st.listBlobs()).map((b) => b.id).sort()).toEqual(['b1', 'b2']);
    expect((await st.listBlobs()).find((b) => b.id === 'b2')?.meta).toEqual({
      mimeType: 'audio/mp4',
      size: 2,
    });
    await st.deleteBlob('b1');
    expect(await st.getBlob('b1')).toBeUndefined();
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

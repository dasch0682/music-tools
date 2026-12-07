import { Blob as NodeBlob } from 'node:buffer';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { hashChunked, isContentId, isTempId, type Hasher } from './contentId';
import { DataError, MB, dataSpaceStatus, isDataError } from './data';
import { openStorage } from './idb';
import { createStubStorage } from './stub';
import type { StorageApi, StoredItem } from './types';

/** A hasher whose results wait until `release()` (to write items before reconciliation). */
function gatedHasher() {
  let open!: () => void;
  const gate = new Promise<void>((r) => (open = r));
  const hasher: Hasher = async (blob) => {
    const id = await hashChunked(blob);
    await gate;
    return id;
  };
  return { hasher, release: () => open() };
}

interface Clock {
  t: number;
  now: () => number;
}
const clock = (): Clock => {
  const c: Clock = { t: 1000, now: () => c.t };
  return c;
};

type Make = (opts: { hasher?: Hasher; now?: () => number }) => Promise<StorageApi>;

// The stub keeps jsdom Blobs; fake-indexeddb needs Node Blobs (it cannot clone jsdom ones).
const backends: Array<[string, Make, (text: string, type?: string) => Blob]> = [
  ['stub', async (o) => createStubStorage(o), (t, type = '') => new Blob([t], { type })],
  [
    'IndexedDB',
    (o) => openStorage({ indexedDB: new IDBFactory(), ...o }),
    (t, type = '') => new NodeBlob([t], { type }) as unknown as Blob,
  ],
];

const take = (id: string, audio?: string): StoredItem =>
  audio === undefined ? { id } : { id, dataRefs: { audio } };

const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return isDataError(e) ? e.code : `other: ${String(e)}`;
  }
  return 'ok';
};

describe.each(backends)('data store (%s)', (_name, make, blob) => {
  it('gives a temporary id at once, then the content id; the temporary id keeps working', async () => {
    const g = gatedHasher();
    const st = await make({ hasher: g.hasher });
    const tmp = await st.putData(blob('hello', 'audio/webm'));
    expect(isTempId(tmp)).toBe(true);
    const before = await st.dataInfo(tmp);
    expect(before).toMatchObject({ id: tmp, temporary: true, size: 5, mimeType: 'audio/webm' });
    g.release();
    const fin = await st.finalId(tmp);
    expect(isContentId(fin)).toBe(true);
    expect(fin).toBe(await hashChunked(blob('hello')));
    expect((await st.listData()).map((d) => d.id)).toEqual([fin]);
    // Lookups by the old temporary id resolve to the final data.
    expect((await st.dataInfo(tmp))?.id).toBe(fin);
    expect(await st.finalId(tmp)).toBe(fin);
    const got = await st.getData(tmp);
    expect(await got?.blob.text()).toBe('hello');
    expect(got?.info).toMatchObject({ id: fin, temporary: false, size: 5 });
  });

  it('stores the same bytes once and re-points every pointer to the existing id', async () => {
    const g = gatedHasher();
    const st = await make({ hasher: g.hasher });
    const a = await st.putData(blob('same bytes'));
    const b = await st.putData(blob('same bytes'));
    expect(a).not.toBe(b);
    await st.put('takes', take('t1', a));
    await st.put('tracks', take('k1', b));
    expect(await st.listData()).toHaveLength(2); // both stored while hashing
    g.release();
    await st.whenSettled();
    const all = await st.listData();
    expect(all).toHaveLength(1);
    const fin = all[0]?.id ?? '';
    expect(all[0]).toMatchObject({ pointers: 2, used: true, temporary: false });
    expect((await st.get('takes', 't1'))?.dataRefs).toEqual({ audio: fin });
    expect((await st.get('tracks', 'k1'))?.dataRefs).toEqual({ audio: fin });
    expect(await st.finalId(a)).toBe(fin);
    expect(await st.finalId(b)).toBe(fin);
    expect(
      (await st.pointersTo(fin)).map((p) => `${p.store}/${p.itemId}/${p.slot}`).sort(),
    ).toEqual(['takes/t1/audio', 'tracks/k1/audio']);
    expect((await st.dataSpace()).totalBytes).toBe(10);
  });

  it('dedups against data stored earlier', async () => {
    const st = await make({});
    const first = await st.finalId(await st.putData(blob('abc')));
    const tmp = await st.putData(blob('abc'));
    await st.put('takes', take('t1', tmp));
    expect(await st.finalId(tmp)).toBe(first);
    expect(await st.listData()).toHaveLength(1);
    expect((await st.get('takes', 't1'))?.dataRefs?.audio).toBe(first);
  });

  it('stores items written with an already reconciled temporary id with the final id', async () => {
    const st = await make({});
    const tmp = await st.putData(blob('x'));
    const fin = await st.finalId(tmp);
    await st.put('takes', take('late', tmp));
    expect((await st.get('takes', 'late'))?.dataRefs).toEqual({ audio: fin });
    expect(await st.pointersTo(fin)).toEqual([{ store: 'takes', itemId: 'late', slot: 'audio' }]);
  });

  it('edits are non-destructive: new content gets a new id, the old stays while pointed to', async () => {
    const c = clock();
    const st = await make({ now: c.now });
    const v1 = await st.finalId(await st.putData(blob('take v1')));
    await st.put('takes', take('t1', v1));
    await st.put('takes', take('t2', v1)); // e.g. a past version kept by another item
    c.t = 2000;
    const v2 = await st.finalId(await st.putData(blob('take v2 edited')));
    expect(v2).not.toBe(v1);
    await st.put('takes', take('t1', v2));
    expect(await st.dataInfo(v1)).toMatchObject({ used: true, pointers: 1 });
    expect(await st.getData(v1)).toBeDefined();
    c.t = 3000;
    await st.delete('takes', 't2');
    const old = await st.dataInfo(v1);
    expect(old).toMatchObject({ used: false, pointers: 0, unusedSince: 3000 });
    expect(await st.getData(v1)).toBeDefined(); // never deleted automatically
  });

  it('tracks pointers and records when the last pointer was removed (D10)', async () => {
    const c = clock();
    const st = await make({ now: c.now });
    const id = await st.finalId(await st.putData(blob('data')));
    // Never pointed to: unused since it was stored.
    expect(await st.dataInfo(id)).toMatchObject({ used: false, unusedSince: 1000 });
    c.t = 1500;
    await st.bulk([
      { op: 'put', store: 'takes', item: take('t1', id) },
      { op: 'put', store: 'presets', item: { id: 'p1', dataRefs: { backing: id } } },
    ]);
    const used = await st.dataInfo(id);
    expect(used).toMatchObject({ used: true, pointers: 2 });
    expect(used?.unusedSince).toBeUndefined();
    c.t = 2000;
    await st.put('takes', take('t1')); // slot removed
    expect(await st.dataInfo(id)).toMatchObject({ used: true, pointers: 1 });
    c.t = 5000;
    await st.delete('presets', 'p1');
    expect(await st.dataInfo(id)).toMatchObject({ used: false, pointers: 0, unusedSince: 5000 });
    c.t = 6000;
    await st.put('takes', take('t1', id));
    expect((await st.dataInfo(id))?.unusedSince).toBeUndefined();
    c.t = 7000;
    await st.put('takes', take('t1', id)); // same pointer again: nothing changes
    expect(await st.dataInfo(id)).toMatchObject({ used: true, pointers: 1 });
  });

  it('keeps pointers to ids that are not stored (e.g. restored items without audio)', async () => {
    const st = await make({});
    await st.put('takes', take('t1', 'c1-3-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'));
    expect(await st.pointersTo('c1-3-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')).toHaveLength(1);
    expect(await st.listData()).toEqual([]);
  });

  it('rejects malformed dataRefs and changes nothing', async () => {
    const st = await make({});
    await expect(st.put('takes', { id: 't1', dataRefs: { audio: 3 } } as never)).rejects.toThrow(
      TypeError,
    );
    await expect(st.put('takes', { id: 't1', dataRefs: ['x'] } as never)).rejects.toThrow();
    expect(await st.list('takes')).toEqual([]);
  });

  it('a failed bulk write changes neither items nor pointers', async () => {
    const st = await make({});
    const id = await st.finalId(await st.putData(blob('d')));
    await st.put('takes', take('t1', id));
    const bad = { id: 'bad', f: () => 1 } as never; // cannot be cloned
    await expect(
      st.bulk([
        { op: 'delete', store: 'takes', id: 't1' },
        { op: 'put', store: 'presets', item: bad },
      ]),
    ).rejects.toThrow();
    expect(await st.get('takes', 't1')).toBeDefined();
    expect(await st.dataInfo(id)).toMatchObject({ used: true, pointers: 1 });
  });

  it('deletes only on an explicit confirmation and refuses used data (all or none)', async () => {
    const st = await make({});
    const used = await st.finalId(await st.putData(blob('used')));
    const tmpUnused = await st.putData(blob('unused'));
    const unused = await st.finalId(tmpUnused);
    await st.put('takes', take('t1', used));

    expect(await code(st.deleteData([unused], undefined as never))).toBe('not-confirmed');
    expect(await code(st.deleteData([unused], { confirmed: false } as never))).toBe(
      'not-confirmed',
    );
    expect(await code(st.deleteData([unused, used], { confirmed: true }))).toBe('in-use');
    expect(await code(st.deleteData([unused, 'nope'], { confirmed: true }))).toBe('not-found');
    expect(await st.listData()).toHaveLength(2); // nothing deleted

    try {
      await st.deleteData([used], { confirmed: true });
    } catch (e) {
      expect(e).toBeInstanceOf(DataError);
      expect((e as DataError).ids).toEqual([used]);
    }
    // A temporary id that was reconciled can be used to delete.
    await st.deleteData([tmpUnused], { confirmed: true });
    expect((await st.listData()).map((d) => d.id)).toEqual([used]);
    expect(await st.getData(unused)).toBeUndefined();
    expect(await st.getData(tmpUnused)).toBeUndefined();
    // Storing the same bytes again works and gives the same content id.
    expect(await st.finalId(await st.putData(blob('unused')))).toBe(unused);
  });

  it('data deleted while it is being hashed is not brought back', async () => {
    const g = gatedHasher();
    const st = await make({ hasher: g.hasher });
    const tmp = await st.putData(blob('gone'));
    await st.deleteData([tmp], { confirmed: true });
    g.release();
    expect(await code(st.finalId(tmp))).toBe('not-found');
    await st.whenSettled();
    expect(await st.listData()).toEqual([]);
  });

  it('keeps data with its temporary id when hashing fails', async () => {
    const st = await make({ hasher: async () => Promise.reject(new Error('no crypto')) });
    const tmp = await st.putData(blob('kept'));
    await st.put('takes', take('t1', tmp));
    await expect(st.finalId(tmp)).rejects.toThrow();
    await st.whenSettled();
    expect(await st.dataInfo(tmp)).toMatchObject({ id: tmp, temporary: true, used: true });
    expect(await (await st.getData(tmp))?.blob.text()).toBe('kept');
  });

  it('refuses a file over the per-file limit with a typed error, storing nothing (D14)', async () => {
    const st = await make({});
    expect(st.dataLimits().maxFileBytes).toBe(5 * MB);
    st.setDataLimits({ maxFileBytes: 4 });
    expect(await code(st.putData(blob('12345')))).toBe('file-limit');
    expect(await code(st.checkRoom(5))).toBe('file-limit');
    expect(await code(st.checkRoom(4))).toBe('ok');
    expect(await st.listData()).toEqual([]);
    expect(await code(st.putData(blob('1234')))).toBe('ok');
  });

  it('refuses writes past the space limit with a typed error, deleting nothing (D12)', async () => {
    const st = await make({});
    expect(st.dataLimits().maxDataBytes).toBe(1024 * MB);
    st.setDataLimits({ maxDataBytes: 10 });
    const a = await st.finalId(await st.putData(blob('12345678')));
    expect((await st.dataSpace()).status).toBe('warn'); // 80 %
    expect(await code(st.checkRoom(3))).toBe('space-limit');
    expect(await code(st.putData(blob('abc')))).toBe('space-limit');
    expect(await code(st.putData(blob('ab')))).toBe('ok');
    expect((await st.dataSpace()).status).toBe('full');
    expect(await code(st.putData(blob('z')))).toBe('space-limit');
    // Unused data still counts and is kept; the limit never deletes anything.
    expect((await st.listData()).map((d) => d.id)).toContain(a);
    // Settings and other items never count against the data limit (D11).
    await st.put('settings', { id: 'big', value: 'x'.repeat(10_000) } as never);
    expect((await st.dataSpace()).totalBytes).toBe(10);
  });

  it('reports used, unused and the real room left', async () => {
    const st = await make({});
    st.setDataLimits({ maxDataBytes: 100 });
    const a = await st.finalId(await st.putData(blob('aaaa')));
    await st.finalId(await st.putData(blob('bbbbbb')));
    await st.put('takes', take('t1', a));
    const space = await st.dataSpace();
    expect(space).toMatchObject({
      usedBytes: 4,
      unusedBytes: 6,
      totalBytes: 10,
      limitRoomBytes: 90,
      status: 'ok',
      limits: { maxDataBytes: 100, maxFileBytes: 5 * MB },
    });
    expect(space.roomLeftBytes).toBeLessThanOrEqual(90);
  });
});

describe('data space', () => {
  it('status: ok below 80 %, warn from 80 %, full at the limit', () => {
    expect(dataSpaceStatus(79, 100)).toBe('ok');
    expect(dataSpaceStatus(80, 100)).toBe('warn');
    expect(dataSpaceStatus(99, 100)).toBe('warn');
    expect(dataSpaceStatus(100, 100)).toBe('full');
    expect(dataSpaceStatus(120, 100)).toBe('full');
  });

  it('real room left is the smaller of the limit room and what the browser reports', async () => {
    const st = await openStorage({
      indexedDB: new IDBFactory(),
      storageManager: {
        persist: async () => true,
        estimate: async () => ({ usage: 0, quota: 50 }),
      },
    });
    st.setDataLimits({ maxDataBytes: 100 });
    expect(await st.dataSpace()).toMatchObject({
      limitRoomBytes: 100,
      browserRoomBytes: 50,
      roomLeftBytes: 50,
    });
    st.setDataLimits({ maxDataBytes: 20 });
    expect((await st.dataSpace()).roomLeftBytes).toBe(20);
  });
});

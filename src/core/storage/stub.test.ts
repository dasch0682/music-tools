import { describe, expect, it } from 'vitest';
import { createStubStorage } from './stub';

describe('stub storage', () => {
  it('stores, lists and deletes items, keeping the optional pieceId', async () => {
    const st = createStubStorage();
    await st.put('takes', { id: 't1', pieceId: 'p1' });
    expect(await st.get('takes', 't1')).toEqual({ id: 't1', pieceId: 'p1' });
    expect(await st.list('takes')).toHaveLength(1);
    await st.delete('takes', 't1');
    expect(await st.get('takes', 't1')).toBeUndefined();
  });

  it('returns copies, filters by piece and applies bulk writes', async () => {
    const st = createStubStorage();
    await st.bulk([
      { op: 'put', store: 'takes', item: { id: 't1', pieceId: 'p1' } },
      { op: 'put', store: 'takes', item: { id: 't2' } },
      { op: 'put', store: 'takes', item: { id: 't3' } },
      { op: 'delete', store: 'takes', id: 't3' },
    ]);
    expect((await st.list('takes', { pieceId: 'p1' })).map((i) => i.id)).toEqual(['t1']);
    expect(await st.list('takes')).toHaveLength(2);
    const t1 = await st.get<{ id: string; pieceId?: string }>('takes', 't1');
    if (t1) t1.pieceId = 'changed';
    expect((await st.get('takes', 't1'))?.pieceId).toBe('p1');
  });

  it('stores data and reports usage (data rules: data.test.ts)', async () => {
    const st = createStubStorage();
    const id = await st.putData(new Blob(['abcd'], { type: 'audio/webm' }));
    expect((await st.dataInfo(id))?.mimeType).toBe('audio/webm');
    expect((await st.estimate()).usage).toBe(4);
    expect(await st.requestPersistent()).toBe(false);
    await st.whenSettled();
  });

  it('serialises writes and rolls back a failed one', async () => {
    const st = createStubStorage();
    const writes = [st.put('takes', { id: 'a' }), st.put('takes', { id: 'b' })];
    const bad = st.bulk([
      { op: 'put', store: 'takes', item: { id: 'c' } },
      { op: 'put', store: 'takes', item: { id: 'd', f: () => 1 } as never },
    ]);
    await Promise.all(writes);
    await expect(bad).rejects.toThrow();
    expect((await st.list('takes')).map((i) => i.id).sort()).toEqual(['a', 'b']);
  });
});

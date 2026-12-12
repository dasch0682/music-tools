import { describe, expect, it } from 'vitest';
import { createStubStorage } from './stub';

describe('stub storage', () => {
  it('stores, lists and deletes items, keeping the optional pieceId', async () => {
    const st = createStubStorage();
    await st.put('settings', { id: 't1', pieceId: 'p1' });
    expect(await st.get('settings', 't1')).toEqual({ id: 't1', pieceId: 'p1' });
    expect(await st.list('settings')).toHaveLength(1);
    await st.delete('settings', 't1');
    expect(await st.get('settings', 't1')).toBeUndefined();
    expect(await st.requestPersistent()).toBe(false);
  });

  it('returns copies, filters by piece and applies bulk writes', async () => {
    const st = createStubStorage();
    await st.bulk([
      { op: 'put', store: 'settings', item: { id: 't1', pieceId: 'p1' } },
      { op: 'put', store: 'settings', item: { id: 't2' } },
      { op: 'put', store: 'settings', item: { id: 't3' } },
      { op: 'delete', store: 'settings', id: 't3' },
    ]);
    expect((await st.list('settings', { pieceId: 'p1' })).map((i) => i.id)).toEqual(['t1']);
    expect(await st.list('settings')).toHaveLength(2);
    const t1 = await st.get<{ id: string; pieceId?: string }>('settings', 't1');
    if (t1) t1.pieceId = 'changed';
    expect((await st.get('settings', 't1'))?.pieceId).toBe('p1');
  });

  it('serialises writes and rolls back a failed one', async () => {
    const st = createStubStorage();
    const writes = [st.put('presets', { id: 'a' }), st.put('presets', { id: 'b' })];
    const bad = st.bulk([
      { op: 'put', store: 'presets', item: { id: 'c' } },
      { op: 'put', store: 'presets', item: { id: 'd', f: () => 1 } as never },
    ]);
    await Promise.all(writes);
    await expect(bad).rejects.toThrow();
    expect((await st.list('presets')).map((i) => i.id).sort()).toEqual(['a', 'b']);
  });
});

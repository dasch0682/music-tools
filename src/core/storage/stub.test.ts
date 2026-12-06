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

  it('stores blobs and reports usage', async () => {
    const st = createStubStorage();
    await st.putBlob('b1', new Blob(['abcd'], { type: 'audio/webm' }));
    expect((await st.getBlob('b1'))?.meta).toMatchObject({ mimeType: 'audio/webm', size: 4 });
    expect((await st.estimate()).usage).toBe(4);
    expect(await st.requestPersistent()).toBe(false);
  });
});

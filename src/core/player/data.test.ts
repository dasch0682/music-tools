import { describe, expect, it } from 'vitest';
import { createStubStorage, isDataError, isTempId, MB } from '../storage';
import { encodeWav, openSource, saveLoopAsNew, sliceChannels, storeNew, wavSize } from './data';

const tone = (n: number, rate = 100) =>
  new Float32Array(n).map((_, i) => Math.sin((2 * Math.PI * i) / rate) * 0.5);

async function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Uint8Array(await blob.arrayBuffer());
}

describe('sources: stored data and imported files', () => {
  it('opens stored data by its id (temporary or final)', async () => {
    const storage = createStubStorage();
    const id = await storage.putData(new Blob(['abc'], { type: 'audio/webm' }));
    expect(isTempId(id)).toBe(true);
    const opened = await openSource(storage, { kind: 'data', id });
    expect(await opened.blob.text()).toBe('abc');
    expect(opened.mimeType).toBe('audio/webm');
    expect(opened.id).toBe(id);
    const final = await storage.finalId(id);
    expect(await (await openSource(storage, { kind: 'data', id: final })).blob.text()).toBe('abc');
    // The temporary id keeps working after reconciliation.
    expect(await (await openSource(storage, { kind: 'data', id })).blob.text()).toBe('abc');
  });
  it('rejects missing data', async () => {
    const err = await openSource(createStubStorage(), { kind: 'data', id: 'c1-1-x' }).catch(
      (e: unknown) => e,
    );
    expect(isDataError(err, 'not-found')).toBe(true);
    const noStore = await openSource(undefined, { kind: 'data', id: 'c1-1-x' }).catch(
      (e: unknown) => e,
    );
    expect(isDataError(noStore, 'not-found')).toBe(true);
  });
  it('opens a picked file without storing it', async () => {
    const storage = createStubStorage();
    const file = new File(['xyz'], 'take.mp4', { type: 'video/mp4' });
    const opened = await openSource(storage, { kind: 'file', file });
    expect(opened.id).toBeUndefined();
    expect(opened.mimeType).toBe('video/mp4');
    expect(await storage.listData()).toEqual([]);
  });
});

describe('WAV encoding', () => {
  it('writes a 16-bit PCM header and interleaved samples', async () => {
    const blob = encodeWav([new Float32Array([0, 1, -1]), new Float32Array([0.5, 0, 0])], 8000);
    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(wavSize(2, 3));
    const b = await bytesOf(blob);
    const v = new DataView(b.buffer);
    expect(String.fromCharCode(...b.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...b.slice(8, 12))).toBe('WAVE');
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(8000);
    expect(v.getUint32(40, true)).toBe(12);
    expect([0, 1, 2, 3, 4, 5].map((i) => v.getInt16(44 + i * 2, true))).toEqual([
      0, 16384, 32767, 0, -32768, 0,
    ]);
  });
  it('cuts the loop out of each channel', () => {
    const [a] = sliceChannels([new Float32Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])], 10, {
      a: 0.2,
      b: 0.5,
    });
    expect(Array.from(a ?? [])).toEqual([2, 3, 4]);
  });
});

describe('data rules (D9): pointers, new ids, limits', () => {
  const decode = async () => ({ sampleRate: 100, channels: [tone(1000)] });

  it('an edit stores new data with a new id and leaves the source untouched', async () => {
    const storage = createStubStorage();
    const original = new Blob(['original-bytes'], { type: 'audio/webm' });
    const srcId = await storage.finalId(await storage.putData(original));
    const before = await storage.getData(srcId);
    const newId = await saveLoopAsNew(storage, decode, original, { a: 1, b: 3 });
    const finalNew = await storage.finalId(newId);
    expect(finalNew).not.toBe(srcId);
    const after = await storage.getData(srcId);
    expect(await after?.blob.text()).toBe('original-bytes');
    expect(after?.info).toEqual(before?.info);
    const saved = await storage.getData(newId);
    expect(saved?.info.mimeType).toBe('audio/wav');
    expect(saved?.info.size).toBe(wavSize(1, 200));
    expect(await storage.listData()).toHaveLength(2);
  });
  it('the same edit twice is stored once (content id)', async () => {
    const storage = createStubStorage();
    const blob = new Blob(['x']);
    const one = await storage.finalId(await saveLoopAsNew(storage, decode, blob, { a: 0, b: 1 }));
    const two = await storage.finalId(await saveLoopAsNew(storage, decode, blob, { a: 0, b: 1 }));
    expect(two).toBe(one);
    await storage.whenSettled();
    expect(await storage.listData()).toHaveLength(1);
  });
  it('refuses an edit over the data space limit and writes nothing', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxDataBytes: 300 });
    const err = await saveLoopAsNew(storage, decode, new Blob(['x']), { a: 0, b: 5 }).catch(
      (e: unknown) => e,
    );
    expect(isDataError(err, 'space-limit')).toBe(true);
    expect(await storage.listData()).toEqual([]);
  });
  it('refuses a file over the per-file limit', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxFileBytes: MB });
    const err = await storeNew(storage, new Blob([new Uint8Array(MB + 1)])).catch(
      (e: unknown) => e,
    );
    expect(isDataError(err, 'file-limit')).toBe(true);
    expect(await storage.listData()).toEqual([]);
  });
  it('stores an import as new data and returns only its id', async () => {
    const storage = createStubStorage();
    const id = await storeNew(storage, new File(['song'], 'song.mp3', { type: 'audio/mpeg' }));
    expect(typeof id).toBe('string');
    expect((await storage.dataInfo(id))?.mimeType).toBe('audio/mpeg');
  });
});

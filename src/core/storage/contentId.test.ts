import { describe, expect, it } from 'vitest';
import {
  CHUNK_BYTES,
  contentIdFromParts,
  hashChunked,
  hashPlain,
  isContentId,
  isTempId,
  newTempId,
  sizeOfContentId,
} from './contentId';

const bytes = (n: number, seed = 1) => {
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = (i * 31 + seed) & 0xff;
  return a;
};

describe('content ids (D13)', () => {
  it('same bytes give the same id; other bytes or another size give another id', async () => {
    const a = await hashChunked(new Blob([bytes(1000)]));
    expect(await hashChunked(new Blob([bytes(1000)], { type: 'audio/ogg' }))).toBe(a);
    expect(await hashChunked(new Blob([bytes(1000, 2)]))).not.toBe(a);
    expect(await hashChunked(new Blob([bytes(999)]))).not.toBe(a);
  });

  it('carries the size and a 256-bit hash: c1-<size>-<base64url>', async () => {
    const id = await hashChunked(new Blob([bytes(1234)]));
    expect(id).toMatch(/^c1-1234-[A-Za-z0-9_-]{43}$/);
    expect(isContentId(id)).toBe(true);
    expect(sizeOfContentId(id)).toBe(1234);
  });

  it('is stable: known value for an empty file and for "abc"', async () => {
    // Frozen values (cross-checked with Python hashlib): ids must never change once data is
    // stored with them. root = SHA-256("mustrain-c1" | u64be size | SHA-256 of each part).
    expect(await hashChunked(new Blob([]))).toBe(
      'c1-0-vaIEQRFoz_j4VlKp7uIIkVkrouC7f4ZrmU9kp_6sPo0',
    );
    const abc = await hashChunked(new Blob(['abc']));
    expect(abc).toBe('c1-3-EXFlAj6ib3ANo-rP5natWyrlOPdKQzbRaysaJ3rWecc');
    const part = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc'));
    expect(abc).toBe(await contentIdFromParts(3, [part]));
  });

  it('hashes parts of CHUNK_BYTES: same result as combining the part hashes by hand', async () => {
    const data = bytes(CHUNK_BYTES * 2 + 17);
    const parts = [
      data.subarray(0, CHUNK_BYTES),
      data.subarray(CHUNK_BYTES, CHUNK_BYTES * 2),
      data.subarray(CHUNK_BYTES * 2),
    ];
    const digests = await Promise.all(parts.map((p) => crypto.subtle.digest('SHA-256', p)));
    const expected = await contentIdFromParts(data.length, digests);
    expect(await hashChunked(new Blob([data]))).toBe(expected);
    // The id depends on the part size, so CHUNK_BYTES is part of the c1 format.
    expect(await hashChunked(new Blob([data]), 1024 * 1024)).not.toBe(expected);
  });

  it('reads one part at a time (memory-bounded)', async () => {
    const blob = new Blob([bytes(CHUNK_BYTES * 3)]);
    const sizes: number[] = [];
    const spy = {
      size: blob.size,
      slice: (a: number, b: number) => {
        sizes.push(b - a);
        return blob.slice(a, b);
      },
    } as unknown as Blob;
    await hashChunked(spy);
    expect(sizes).toEqual([CHUNK_BYTES, CHUNK_BYTES, CHUNK_BYTES]);
  });

  it('plain hashing (benchmark only) is the SHA-256 of the whole file', async () => {
    expect(await hashPlain(new Blob(['abc']))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('temporary ids are anything that is not a content id', () => {
    const t = newTempId();
    expect(t).toMatch(/^t-[0-9a-f-]{36}$/);
    expect(isTempId(t)).toBe(true);
    expect(newTempId()).not.toBe(t);
    expect(isTempId('rec-1')).toBe(true); // T05-era id
    expect(isContentId('c1-01-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')).toBe(false);
    expect(isContentId('c1-1-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')).toBe(false); // 42 chars
    expect(sizeOfContentId(t)).toBeUndefined();
  });
});

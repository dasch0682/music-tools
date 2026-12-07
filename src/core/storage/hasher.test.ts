import { describe, expect, it, vi } from 'vitest';
import { hashChunked } from './contentId';
import { createWorkerHasher, type HashRequest, type HashResponse, type WorkerLike } from './hasher';

/** A fake worker that answers like `hash.worker.ts` (or fails on demand). */
function fakeWorker(mode: 'ok' | 'error-reply' | 'crash' = 'ok') {
  const sent: HashRequest[] = [];
  const w: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(msg) {
      sent.push(msg);
      void (async () => {
        if (mode === 'crash') {
          w.onerror?.({ message: 'boom' } as ErrorEvent);
          return;
        }
        const reply: HashResponse =
          mode === 'ok' ? { n: msg.n, id: await hashChunked(msg.blob) } : { n: msg.n, error: 'x' };
        w.onmessage?.({ data: reply } as MessageEvent<HashResponse>);
      })();
    },
  };
  return { w, sent };
}

describe('worker hasher', () => {
  it('hashes in the worker and matches the in-thread result', async () => {
    const { w, sent } = fakeWorker();
    const fallback = vi.fn(hashChunked);
    const h = createWorkerHasher(() => w, fallback);
    const [a, b] = await Promise.all([h(new Blob(['one'])), h(new Blob(['two']))]);
    expect(a).toBe(await hashChunked(new Blob(['one'])));
    expect(b).toBe(await hashChunked(new Blob(['two'])));
    expect(sent.map((m) => m.n)).toEqual([0, 1]);
    expect(fallback).not.toHaveBeenCalled();
  });

  it('starts one worker only, on first use', async () => {
    const { w } = fakeWorker();
    const create = vi.fn(() => w);
    const h = createWorkerHasher(create);
    expect(create).not.toHaveBeenCalled();
    await h(new Blob(['a']));
    await h(new Blob(['b']));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('falls back to in-thread hashing without workers, on an error reply or a crash', async () => {
    const expected = await hashChunked(new Blob(['x']));
    expect(await createWorkerHasher(() => undefined)(new Blob(['x']))).toBe(expected);
    expect(await createWorkerHasher(() => fakeWorker('error-reply').w)(new Blob(['x']))).toBe(
      expected,
    );
    const crash = fakeWorker('crash');
    const h = createWorkerHasher(() => crash.w);
    expect(await h(new Blob(['x']))).toBe(expected);
    expect(await h(new Blob(['x']))).toBe(expected); // worker given up: no new message
    expect(crash.sent).toHaveLength(1);
  });

  it('passes a benchmark part size to the worker', async () => {
    const { w, sent } = fakeWorker();
    await createWorkerHasher(() => w, hashChunked, 1024)(new Blob(['x']));
    expect(sent[0]?.chunkBytes).toBe(1024);
  });
});

import { inThreadHasher, type DataId, type Hasher } from './contentId';

/** Message to the hash worker. `chunkBytes` is only set by benchmarks. */
export interface HashRequest {
  n: number;
  blob: Blob;
  chunkBytes?: number;
}
export type HashResponse = { n: number; id: DataId } | { n: number; error: string };

/** The part of `Worker` the hasher uses (injectable for tests). */
export interface WorkerLike {
  postMessage(message: HashRequest): void;
  onmessage: ((e: MessageEvent<HashResponse>) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
}

function startWorker(): WorkerLike | undefined {
  if (typeof Worker === 'undefined') return undefined;
  try {
    return new Worker(new URL('./hash.worker.ts', import.meta.url), {
      type: 'module',
    }) as unknown as WorkerLike;
  } catch {
    return undefined;
  }
}

/**
 * Hasher running in a background worker (one worker, started on first use). Falls back to
 * hashing on the calling thread (still async, one part at a time) where workers are missing or
 * the worker fails to start.
 */
export function createWorkerHasher(
  create: () => WorkerLike | undefined = startWorker,
  fallback: Hasher = inThreadHasher,
  /** Benchmarks only: another part size (ids are defined with the default). */
  chunkBytes?: number,
): Hasher {
  let worker: WorkerLike | undefined;
  let broken = false;
  let next = 0;
  const waiting = new Map<number, { resolve: (id: DataId) => void; reject: (e: Error) => void }>();

  const fail = (message: string) => {
    broken = true;
    worker = undefined;
    for (const w of waiting.values()) w.reject(new Error(message));
    waiting.clear();
  };

  const get = (): WorkerLike | undefined => {
    if (broken) return undefined;
    if (!worker) {
      worker = create();
      if (!worker) {
        broken = true;
        return undefined;
      }
      worker.onmessage = (e) => {
        const w = waiting.get(e.data.n);
        if (!w) return;
        waiting.delete(e.data.n);
        if ('id' in e.data) w.resolve(e.data.id);
        else w.reject(new Error(e.data.error));
      };
      worker.onerror = (e) => fail(e.message || 'Hash worker failed');
    }
    return worker;
  };

  return (blob: Blob): Promise<DataId> => {
    const w = get();
    if (!w) return fallback(blob);
    const n = next++;
    return new Promise<DataId>((resolve, reject) => {
      waiting.set(n, { resolve, reject });
      const req: HashRequest = { n, blob };
      if (chunkBytes !== undefined) req.chunkBytes = chunkBytes;
      w.postMessage(req);
    }).catch(() => fallback(blob));
  };
}

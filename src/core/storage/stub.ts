import type { StorageApi, StorageOp, StoredItem, StoreName } from './types';

/**
 * In-memory STUB of the storage layer: same contract as the IndexedDB layer, nothing persisted.
 * Writes are serialised and all or none, like IndexedDB transactions.
 */
export function createStubStorage(): StorageApi {
  let state = new Map<StoreName, Map<string, StoredItem>>();
  const copy = <T>(v: T): T => structuredClone(v);
  const store = (s: typeof state, name: StoreName) => {
    let m = s.get(name);
    if (!m) s.set(name, (m = new Map()));
    return m;
  };

  // One transaction at a time.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T> | T): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };
  const write = (ops: readonly StorageOp[]) =>
    serial(() => {
      const draft = new Map([...state].map(([k, m]) => [k, new Map(m)]));
      for (const o of ops) {
        if (o.op === 'put') store(draft, o.store).set(o.item.id, copy(o.item));
        else store(draft, o.store).delete(o.id);
      }
      state = draft; // commit only when everything succeeded
    });

  return {
    schemaVersion: 0,
    get: <T extends StoredItem>(name: StoreName, id: string) =>
      serial(() => {
        const v = store(state, name).get(id);
        return (v && copy(v)) as T | undefined;
      }),
    put: (name, item) => write([{ op: 'put', store: name, item }]),
    delete: (name, id) => write([{ op: 'delete', store: name, id }]),
    list: <T extends StoredItem>(name: StoreName, filter: { pieceId?: string } = {}) =>
      serial(
        () =>
          [...store(state, name).values()]
            .filter((i) => filter.pieceId === undefined || i.pieceId === filter.pieceId)
            .map(copy) as T[],
      ),
    bulk: (ops) => write(ops),
    requestPersistent: async () => false,
    estimate: async () => ({}),
  };
}

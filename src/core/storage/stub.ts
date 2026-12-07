import {
  createStorageApi,
  type DataOptions,
  type DataRecord,
  type DataTx,
  type PointerRecord,
} from './data';
import type { StorageApi, StoredItem, StoreName } from './types';

/**
 * In-memory STUB of the storage layer: same rules as the IndexedDB layer (`data.ts`), nothing
 * persisted. Writes are serialised and all or none, like IndexedDB transactions.
 */
export function createStubStorage(options: DataOptions = {}): StorageApi {
  interface State {
    items: Map<StoreName, Map<string, StoredItem>>;
    records: Map<string, DataRecord>;
    blobs: Map<string, Blob>;
    pointers: Map<string, PointerRecord>;
    aliases: Map<string, string>;
  }
  let state: State = {
    items: new Map(),
    records: new Map(),
    blobs: new Map(),
    pointers: new Map(),
    aliases: new Map(),
  };
  const copy = <T>(v: T): T => structuredClone(v);
  // Blobs are kept by reference (immutable); everything else is copied in and out.
  const snapshot = (s: State): State => ({
    items: new Map(
      [...s.items].map(([k, m]) => [k, new Map([...m].map(([i, v]) => [i, copy(v)]))]),
    ),
    records: new Map([...s.records].map(([k, v]) => [k, copy(v)])),
    blobs: new Map(s.blobs),
    pointers: new Map([...s.pointers].map(([k, v]) => [k, copy(v)])),
    aliases: new Map(s.aliases),
  });

  const txOf = (s: State, writable: boolean): DataTx => {
    const w = () => {
      if (!writable) throw new Error('Read-only transaction');
    };
    const store = (name: StoreName) => {
      let m = s.items.get(name);
      if (!m) s.items.set(name, (m = new Map()));
      return m;
    };
    return {
      getItem: async (name, id) => {
        const v = store(name).get(id);
        return v && copy(v);
      },
      putItem: async (name, item) => (w(), void store(name).set(item.id, copy(item))),
      deleteItem: async (name, id) => (w(), void store(name).delete(id)),
      listItems: async (name, pieceId) =>
        [...store(name).values()]
          .filter((i) => pieceId === undefined || i.pieceId === pieceId)
          .map(copy),
      getRecord: async (id) => {
        const r = s.records.get(id);
        return r && copy(r);
      },
      putRecord: async (r) => (w(), void s.records.set(r.id, copy(r))),
      deleteRecord: async (id) => (w(), void s.records.delete(id)),
      allRecords: async () => [...s.records.values()].map(copy),
      getBlob: async (key) => s.blobs.get(key),
      putBlob: async (key, blob) => (w(), void s.blobs.set(key, blob)),
      deleteBlob: async (key) => (w(), void s.blobs.delete(key)),
      pointersOf: async (id) => [...s.pointers.values()].filter((p) => p.dataId === id).map(copy),
      allPointers: async () => [...s.pointers.values()].map(copy),
      putPointer: async (p) => (w(), void s.pointers.set(p.key, copy(p))),
      deletePointer: async (key) => (w(), void s.pointers.delete(key)),
      getAlias: async (id) => s.aliases.get(id),
      putAlias: async (id, to) => (w(), void s.aliases.set(id, to)),
      aliasesTo: async (to) => [...s.aliases].filter(([, t]) => t === to).map(([id]) => id),
      deleteAlias: async (id) => (w(), void s.aliases.delete(id)),
    };
  };

  // One transaction at a time.
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => undefined);
    return run;
  };

  return createStorageApi(
    {
      schemaVersion: 0,
      read: (fn) => serial(() => fn(txOf(state, false))),
      write: (fn) =>
        serial(async () => {
          const draft = snapshot(state);
          const result = await fn(txOf(draft, true));
          state = draft; // commit only when everything succeeded
          return result;
        }),
      requestPersistent: async () => false,
      estimate: async () => ({
        usage: [...state.records.values()].reduce((n, r) => n + r.size, 0),
      }),
    },
    options,
  );
}

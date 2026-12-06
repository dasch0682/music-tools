import type { BlobMeta, StorageApi, StoredItem, StoreName } from './types';

/**
 * In-memory STUB of the storage layer. Nothing is persisted.
 * T05 (#5) replaces it with the versioned IndexedDB implementation.
 */
export function createStubStorage(): StorageApi {
  const stores = new Map<StoreName, Map<string, StoredItem>>();
  const blobs = new Map<string, { blob: Blob; meta: BlobMeta }>();
  const store = (name: StoreName) => {
    let s = stores.get(name);
    if (!s) stores.set(name, (s = new Map()));
    return s;
  };
  const copy = <T>(v: T): T => structuredClone(v);

  return {
    schemaVersion: 0,
    get: async <T extends StoredItem>(name: StoreName, id: string) => {
      const item = store(name).get(id);
      return item && (copy(item) as T);
    },
    put: async (name, item) => void store(name).set(item.id, copy(item)),
    delete: async (name, id) => void store(name).delete(id),
    list: async <T extends StoredItem>(name: StoreName, filter: { pieceId?: string } = {}) =>
      [...store(name).values()]
        .filter((i) => filter.pieceId === undefined || i.pieceId === filter.pieceId)
        .map((i) => copy(i) as T),
    bulk: async (ops) => {
      for (const o of ops) {
        if (o.op === 'put') store(o.store).set(o.item.id, copy(o.item));
        else store(o.store).delete(o.id);
      }
    },
    putBlob: async (id, blob, meta) =>
      void blobs.set(id, {
        blob,
        meta: {
          mimeType: blob.type,
          size: blob.size,
          ...(meta?.pieceId !== undefined && { pieceId: meta.pieceId }),
        },
      }),
    getBlob: async (id) => blobs.get(id),
    deleteBlob: async (id) => void blobs.delete(id),
    listBlobs: async () => [...blobs].map(([id, b]) => ({ id, meta: b.meta })),
    requestPersistent: async () => false,
    estimate: async () => ({ usage: [...blobs.values()].reduce((n, b) => n + b.meta.size, 0) }),
  };
}

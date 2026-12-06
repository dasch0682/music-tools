import type { BlobMeta, StorageApi, StorageEstimate, StoredItem, StoreName } from './types';

/** Name of the IndexedDB database. */
export const DB_NAME = 'mustrain';
/** Object store holding audio blobs (`{ id, blob, meta }`). */
const BLOB_STORE = 'blobs';
const ITEM_STORES: readonly StoreName[] = ['settings', 'presets', 'takes', 'tracks'];

/**
 * One migration upgrades the database from version `n - 1` to `n`
 * (`MIGRATIONS[n - 1]`). Runs inside the `versionchange` transaction.
 * Never edit a released migration: append a new one.
 */
export type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

export const MIGRATIONS: readonly Migration[] = [
  // v1: item stores keyed by `id`, with a `pieceId` index (reserved for Pieces); blob store.
  (db) => {
    for (const name of ITEM_STORES) {
      db.createObjectStore(name, { keyPath: 'id' }).createIndex('pieceId', 'pieceId');
    }
    db.createObjectStore(BLOB_STORE, { keyPath: 'id' }).createIndex('pieceId', 'meta.pieceId');
  },
];

/** Browser services the layer needs; injectable so tests can pass fakes. */
export interface IdbDeps {
  indexedDB: IDBFactory;
  /** `navigator.storage`; may be missing in some environments. */
  storageManager?: Pick<StorageManager, 'persist' | 'estimate'>;
  name?: string;
  migrations?: readonly Migration[];
}

interface BlobRecord {
  id: string;
  blob: Blob;
  meta: BlobMeta;
}

const req = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
  });

function open(deps: IdbDeps): Promise<IDBDatabase> {
  const migrations = deps.migrations ?? MIGRATIONS;
  return new Promise((resolve, reject) => {
    const r = deps.indexedDB.open(deps.name ?? DB_NAME, migrations.length);
    r.onupgradeneeded = (e) => {
      const tx = r.transaction;
      if (!tx) return;
      for (let v = e.oldVersion; v < migrations.length; v++) migrations[v]?.(r.result, tx);
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another open tab'));
  });
}

/**
 * Real storage layer on IndexedDB. Resolves after the schema is migrated to the
 * latest version. Same contract as the stub (`StorageApi`).
 */
export async function openStorage(
  deps: IdbDeps = { indexedDB, storageManager: globalThis.navigator?.storage },
): Promise<StorageApi> {
  const db = await open(deps);
  // Another tab upgrading the schema must not stay blocked by this connection.
  db.onversionchange = () => db.close();
  const sm = deps.storageManager;

  return {
    schemaVersion: db.version,
    get: async <T extends StoredItem>(store: StoreName, id: string) =>
      (await req(db.transaction(store).objectStore(store).get(id))) as T | undefined,
    put: async (store, item) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(item);
      await done(tx);
    },
    delete: async (store, id) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(id);
      await done(tx);
    },
    list: async <T extends StoredItem>(store: StoreName, filter: { pieceId?: string } = {}) => {
      const os = db.transaction(store).objectStore(store);
      return (await req(
        filter.pieceId === undefined ? os.getAll() : os.index('pieceId').getAll(filter.pieceId),
      )) as T[];
    },
    bulk: async (ops) => {
      if (ops.length === 0) return;
      const tx = db.transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
      try {
        for (const o of ops) {
          const os = tx.objectStore(o.store);
          if (o.op === 'put') os.put(o.item);
          else os.delete(o.id);
        }
      } catch (e) {
        tx.abort();
        await done(tx).catch(() => undefined);
        throw e;
      }
      await done(tx);
    },
    putBlob: async (id, blob, meta) => {
      const record: BlobRecord = {
        id,
        blob,
        meta: {
          mimeType: blob.type,
          size: blob.size,
          ...(meta?.pieceId !== undefined && { pieceId: meta.pieceId }),
        },
      };
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).put(record);
      await done(tx);
    },
    getBlob: async (id) => {
      const r = (await req(db.transaction(BLOB_STORE).objectStore(BLOB_STORE).get(id))) as
        BlobRecord | undefined;
      return r && { blob: r.blob, meta: r.meta };
    },
    deleteBlob: async (id) => {
      const tx = db.transaction(BLOB_STORE, 'readwrite');
      tx.objectStore(BLOB_STORE).delete(id);
      await done(tx);
    },
    listBlobs: async () => {
      const all = (await req(
        db.transaction(BLOB_STORE).objectStore(BLOB_STORE).getAll(),
      )) as BlobRecord[];
      return all.map((r) => ({ id: r.id, meta: r.meta }));
    },
    requestPersistent: async () => {
      if (!sm?.persist) return false;
      try {
        return await sm.persist();
      } catch {
        return false;
      }
    },
    estimate: async (): Promise<StorageEstimate> => {
      if (!sm?.estimate) return {};
      try {
        const { usage, quota } = await sm.estimate();
        return {
          ...(usage !== undefined && { usage }),
          ...(quota !== undefined && { quota }),
        };
      } catch {
        return {};
      }
    },
  };
}

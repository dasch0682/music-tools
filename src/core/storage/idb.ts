import type { StorageApi, StorageEstimate, StorageOp, StoredItem, StoreName } from './types';

/** Name of the IndexedDB database. */
export const DB_NAME = 'mustrain';
/** T05 layout only: audio blobs (`{ id, blob, meta }`); moved to the data stores by v2. */
const LEGACY_BLOB_STORE = 'blobs';
/**
 * Item stores created by the v1 migration. Frozen: later stores get their own migration.
 * `takes` and `tracks` (Recorder, Looper; removed by SPEC §13 D30) are kept as they are.
 */
const V1_ITEM_STORES = ['settings', 'presets', 'takes', 'tracks'] as const;
/** Settings history (v3, T27). */
const HISTORY: StoreName = 'history';
/**
 * Data stores (v2): records, bytes, pointers, temporary-id aliases. Audio of the removed
 * Recorder and Looper is kept there untouched; nothing reads it since D30.
 */
const DATA = 'data';
const BYTES = 'dataBytes';
const POINTERS = 'dataPointers';
const ALIASES = 'dataAliases';
/** Content ids of the v2 data layout (`c1-<size>-<sha256 base64url>`). */
const CONTENT_ID = /^c1-(0|[1-9][0-9]*)-[A-Za-z0-9_-]{43}$/;

/**
 * One migration upgrades the database from version `n - 1` to `n`
 * (`MIGRATIONS[n - 1]`). Runs inside the `versionchange` transaction.
 * Never edit a released migration: append a new one.
 */
export type Migration = (db: IDBDatabase, tx: IDBTransaction) => void;

/** Clock used by the v2 upgrade for the moved data; tests can fix it. */
let migrationNow: () => number = Date.now;

/** Tests only: the clock used by the v2 upgrade. */
export function setMigrationClock(now: () => number): void {
  migrationNow = now;
}

interface LegacyBlob {
  id: string;
  blob: Blob;
  meta?: { mimeType?: string };
}

export const MIGRATIONS: readonly Migration[] = [
  // v1: item stores keyed by `id`, with a `pieceId` index (reserved for Pieces); blob store.
  (db) => {
    for (const name of V1_ITEM_STORES) {
      db.createObjectStore(name, { keyPath: 'id' }).createIndex('pieceId', 'pieceId');
    }
    db.createObjectStore(LEGACY_BLOB_STORE, { keyPath: 'id' }).createIndex(
      'pieceId',
      'meta.pieceId',
    );
  },
  // v2 (T26, SPEC §13 D9/D13): immutable data addressed by content ids, with pointers.
  // T05 blobs move to the data stores under their old id, which counts as a temporary id: the
  // app hashes them after opening and reconciles them to content ids (old id kept as an alias).
  (db, tx) => {
    db.createObjectStore(DATA, { keyPath: 'id' });
    db.createObjectStore(BYTES, { keyPath: 'key' });
    db.createObjectStore(POINTERS, { keyPath: 'key' }).createIndex('dataId', 'dataId');
    db.createObjectStore(ALIASES, { keyPath: 'id' }).createIndex('to', 'to');
    const old = tx.objectStore(LEGACY_BLOB_STORE).getAll();
    old.onsuccess = () => {
      const at = migrationNow();
      for (const r of old.result as LegacyBlob[]) {
        // An old id that happens to look like a content id must not skip hashing.
        const id = CONTENT_ID.test(r.id) ? `legacy-${r.id}` : r.id;
        const blobKey = `legacy-${r.id}`;
        tx.objectStore(BYTES).put({ key: blobKey, blob: r.blob });
        const record = {
          id,
          blobKey,
          mimeType: r.meta?.mimeType ?? r.blob.type ?? '',
          size: r.blob.size,
          createdAt: at,
          unusedSince: at,
        };
        tx.objectStore(DATA).put(record);
        if (id !== r.id) tx.objectStore(ALIASES).put({ id: r.id, to: id });
      }
      db.deleteObjectStore(LEGACY_BLOB_STORE);
    };
  },
  // v3 (T27, SPEC §13 D8/D11): settings history (safety snapshots and named entries). Settings,
  // not data: never counted in the data space.
  (db) => {
    db.createObjectStore(HISTORY, { keyPath: 'id' }).createIndex('pieceId', 'pieceId');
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
 * Real storage layer on IndexedDB. Resolves after the schema is upgraded to the latest
 * version. Same contract as the stub (`StorageApi`).
 */
export async function openStorage(
  deps: IdbDeps = { indexedDB, storageManager: globalThis.navigator?.storage },
): Promise<StorageApi> {
  const db = await open(deps);
  // Another tab upgrading the schema must not stay blocked by this connection.
  db.onversionchange = () => db.close();
  const sm = deps.storageManager;

  const read = async <T>(store: StoreName, fn: (os: IDBObjectStore) => IDBRequest): Promise<T> => {
    const tx = db.transaction(store, 'readonly');
    return (await req(fn(tx.objectStore(store)))) as T;
  };

  /** All or none: one transaction over the stores the writes touch. */
  const write = async (ops: readonly StorageOp[]): Promise<void> => {
    if (ops.length === 0) return;
    const tx = db.transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
    const finished = done(tx);
    try {
      for (const o of ops) {
        const os = tx.objectStore(o.store);
        if (o.op === 'put') os.put(o.item);
        else os.delete(o.id);
      }
    } catch (e) {
      try {
        tx.abort();
      } catch {
        // already finished
      }
      await finished.catch(() => undefined);
      throw e;
    }
    await finished;
  };

  return {
    schemaVersion: db.version,
    get: <T extends StoredItem>(store: StoreName, id: string) =>
      read<T | undefined>(store, (os) => os.get(id)),
    put: (store, item) => write([{ op: 'put', store, item }]),
    delete: (store, id) => write([{ op: 'delete', store, id }]),
    list: <T extends StoredItem>(store: StoreName, filter: { pieceId?: string } = {}) =>
      read<T[]>(store, (os) =>
        filter.pieceId === undefined ? os.getAll() : os.index('pieceId').getAll(filter.pieceId),
      ),
    bulk: write,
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

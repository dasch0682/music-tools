import { isContentId, type Hasher } from './contentId';
import { createStorageApi, type DataRecord, type DataTx, type PointerRecord } from './data';
import { createWorkerHasher } from './hasher';
import type { StorageApi, StorageEstimate, StoredItem, StoreName } from './types';

/** Name of the IndexedDB database. */
export const DB_NAME = 'mustrain';
/** T05 layout only: audio blobs (`{ id, blob, meta }`); moved to the data stores by v2. */
const LEGACY_BLOB_STORE = 'blobs';
/** Item stores created by the v1 migration. Frozen: later stores get their own migration. */
const V1_ITEM_STORES: readonly StoreName[] = ['settings', 'presets', 'takes', 'tracks'];
/** Settings history (v3, T27). */
const HISTORY: StoreName = 'history';
const ITEM_STORES: readonly StoreName[] = [...V1_ITEM_STORES, HISTORY];
/** Data stores (v2): records, bytes, pointers, temporary-id aliases. */
const DATA = 'data';
const BYTES = 'dataBytes';
const POINTERS = 'dataPointers';
const ALIASES = 'dataAliases';
const ALL_STORES = [...ITEM_STORES, DATA, BYTES, POINTERS, ALIASES];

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
        const id = isContentId(r.id) ? `legacy-${r.id}` : r.id;
        const blobKey = `legacy-${r.id}`;
        tx.objectStore(BYTES).put({ key: blobKey, blob: r.blob });
        const record: DataRecord = {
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
  /** Computes content ids. Default: background worker (in-thread fallback). */
  hasher?: Hasher;
  /** Clock (ms since epoch). */
  now?: () => number;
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

/** Data-store access inside one IndexedDB transaction. */
function txOf(tx: IDBTransaction): DataTx {
  const os = (name: string) => tx.objectStore(name);
  return {
    getItem: async (store, id) => (await req(os(store).get(id))) as StoredItem | undefined,
    putItem: async (store, item) => void (await req(os(store).put(item))),
    deleteItem: async (store, id) => void (await req(os(store).delete(id))),
    listItems: async (store, pieceId) =>
      (await req(
        pieceId === undefined ? os(store).getAll() : os(store).index('pieceId').getAll(pieceId),
      )) as StoredItem[],
    getRecord: async (id) => (await req(os(DATA).get(id))) as DataRecord | undefined,
    putRecord: async (r) => void (await req(os(DATA).put(r))),
    deleteRecord: async (id) => void (await req(os(DATA).delete(id))),
    allRecords: async () => (await req(os(DATA).getAll())) as DataRecord[],
    getBlob: async (key) => ((await req(os(BYTES).get(key))) as { blob: Blob } | undefined)?.blob,
    putBlob: async (key, blob) => void (await req(os(BYTES).put({ key, blob }))),
    deleteBlob: async (key) => void (await req(os(BYTES).delete(key))),
    pointersOf: async (id) =>
      (await req(os(POINTERS).index('dataId').getAll(id))) as PointerRecord[],
    allPointers: async () => (await req(os(POINTERS).getAll())) as PointerRecord[],
    putPointer: async (p) => void (await req(os(POINTERS).put(p))),
    deletePointer: async (key) => void (await req(os(POINTERS).delete(key))),
    getAlias: async (id) => ((await req(os(ALIASES).get(id))) as { to: string } | undefined)?.to,
    putAlias: async (id, to) => void (await req(os(ALIASES).put({ id, to }))),
    aliasesTo: async (to) =>
      ((await req(os(ALIASES).index('to').getAllKeys(to))) as IDBValidKey[]).map(String),
    deleteAlias: async (id) => void (await req(os(ALIASES).delete(id))),
  };
}

/**
 * Real storage layer on IndexedDB. Resolves after the schema is upgraded to the latest
 * version. Same contract as the stub (`StorageApi`); the rules live in `data.ts`.
 */
export async function openStorage(
  deps: IdbDeps = { indexedDB, storageManager: globalThis.navigator?.storage },
): Promise<StorageApi> {
  const db = await open(deps);
  // Another tab upgrading the schema must not stay blocked by this connection.
  db.onversionchange = () => db.close();
  const sm = deps.storageManager;
  // Every transaction covers every store (items and data change together); tests may pass
  // migrations that create only some of them.
  const stores = ALL_STORES.filter((n) => db.objectStoreNames.contains(n));

  const run = async <T>(mode: IDBTransactionMode, fn: (tx: DataTx) => Promise<T>): Promise<T> => {
    const tx = db.transaction(stores, mode);
    const finished = done(tx);
    let result: T;
    try {
      // Only IndexedDB requests are awaited inside, so the transaction stays active.
      result = await fn(txOf(tx));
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
    return result;
  };

  return createStorageApi(
    {
      schemaVersion: db.version,
      read: (fn) => run('readonly', fn),
      write: (fn) => run('readwrite', fn),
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
    },
    {
      hasher: deps.hasher ?? createWorkerHasher(),
      ...(deps.now && { now: deps.now }),
    },
  );
}

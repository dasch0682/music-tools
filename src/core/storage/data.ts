/**
 * Rules of the data store shared by the IndexedDB layer and the stub (SPEC §7, §13 D9–D14):
 * pointer tracking, reconciliation of temporary ids, limits and deletion. Each backend only
 * supplies transactions (`DataBackend`); everything here runs inside one of them, so a failure
 * leaves storage unchanged.
 */
import { inThreadHasher, isContentId, newTempId, type DataId, type Hasher } from './contentId';
import type {
  DataErrorCode,
  DataInfo,
  DataLimits,
  DataPointer,
  DataRefs,
  DataSpaceStatus,
  StorageApi,
  StorageEstimate,
  StorageOp,
  StoredItem,
  StoreName,
} from './types';

/** 1 MB as used by the data settings (binary: 1024 × 1024 bytes). */
export const MB = 1024 * 1024;

/** About 80 % of the space limit used: show a notice (D12). */
export const DATA_SPACE_WARN_RATIO = 0.8;

/** Limits until the app sets them from its settings (same values as the setting defaults). */
export const DEFAULT_DATA_LIMITS: DataLimits = { maxDataBytes: 1024 * MB, maxFileBytes: 5 * MB };

export class DataError extends Error {
  constructor(
    readonly code: DataErrorCode,
    message: string,
    /** The ids concerned (`in-use`, `not-found`). */
    readonly ids: readonly DataId[] = [],
  ) {
    super(message);
    this.name = 'DataError';
  }
}

export const isDataError = (e: unknown, code?: DataErrorCode): e is DataError =>
  e instanceof DataError && (code === undefined || e.code === code);

/** Status for the notice and the meter: `warn` from 80 % of the limit, `full` at the limit. */
export function dataSpaceStatus(totalBytes: number, maxDataBytes: number): DataSpaceStatus {
  if (totalBytes >= maxDataBytes) return 'full';
  return totalBytes >= maxDataBytes * DATA_SPACE_WARN_RATIO ? 'warn' : 'ok';
}

/** Throws the `DataError` a write of `size` bytes would get. */
export function checkLimits(size: number, totalBytes: number, limits: DataLimits): void {
  if (size > limits.maxFileBytes) {
    throw new DataError('file-limit', `File of ${size} bytes is over the per-file limit`);
  }
  if (totalBytes + size > limits.maxDataBytes) {
    throw new DataError('space-limit', 'Not enough room before the data space limit');
  }
}

/** The pointers of an item. Throws on a malformed `dataRefs`. */
export function refsOf(item: StoredItem | undefined): Map<string, DataId> {
  const out = new Map<string, DataId>();
  const refs: unknown = item?.dataRefs;
  if (refs === undefined) return out;
  if (refs === null || typeof refs !== 'object' || Array.isArray(refs)) {
    throw new TypeError('dataRefs must be an object of data ids');
  }
  for (const [slot, id] of Object.entries(refs)) {
    if (typeof id !== 'string' || id === '') {
      throw new TypeError(`dataRefs.${slot} must be a data id`);
    }
    out.set(slot, id);
  }
  return out;
}

/** Stored record of one piece of data (the bytes live under `blobKey`). */
export interface DataRecord {
  id: DataId;
  blobKey: string;
  mimeType: string;
  size: number;
  createdAt: number;
  unusedSince?: number;
}

/** Stored pointer (one item slot → data id). */
export interface PointerRecord extends DataPointer {
  key: string;
  dataId: DataId;
}

export const pointerKey = (store: StoreName, itemId: string, slot: string) =>
  JSON.stringify([store, itemId, slot]);

/** Access to storage inside one transaction. Writes throw in a read transaction. */
export interface DataTx {
  getItem(store: StoreName, id: string): Promise<StoredItem | undefined>;
  putItem(store: StoreName, item: StoredItem): Promise<void>;
  deleteItem(store: StoreName, id: string): Promise<void>;
  listItems(store: StoreName, pieceId?: string): Promise<StoredItem[]>;
  getRecord(id: DataId): Promise<DataRecord | undefined>;
  putRecord(record: DataRecord): Promise<void>;
  deleteRecord(id: DataId): Promise<void>;
  allRecords(): Promise<DataRecord[]>;
  getBlob(key: string): Promise<Blob | undefined>;
  putBlob(key: string, blob: Blob): Promise<void>;
  deleteBlob(key: string): Promise<void>;
  pointersOf(dataId: DataId): Promise<PointerRecord[]>;
  allPointers(): Promise<PointerRecord[]>;
  putPointer(pointer: PointerRecord): Promise<void>;
  deletePointer(key: string): Promise<void>;
  /** Temporary id → content id it was reconciled to. */
  getAlias(id: DataId): Promise<DataId | undefined>;
  putAlias(id: DataId, to: DataId): Promise<void>;
  aliasesTo(to: DataId): Promise<DataId[]>;
  deleteAlias(id: DataId): Promise<void>;
}

/** A storage backend: runs a function in one transaction (all or none for writes). */
export interface DataBackend {
  schemaVersion: number;
  read<T>(fn: (tx: DataTx) => Promise<T>): Promise<T>;
  write<T>(fn: (tx: DataTx) => Promise<T>): Promise<T>;
  requestPersistent(): Promise<boolean>;
  estimate(): Promise<StorageEstimate>;
}

export interface DataOptions {
  /** Computes content ids. Default: in a background worker where available (see `idb.ts`). */
  hasher?: Hasher;
  /** Clock (ms since epoch); injectable for tests. */
  now?: () => number;
  /** New temporary ids; injectable for tests. */
  newId?: () => DataId;
  /** New keys for stored bytes; injectable for tests. */
  newBlobKey?: () => string;
}

async function resolveId(tx: DataTx, id: DataId): Promise<DataId> {
  return (await tx.getAlias(id)) ?? id;
}

/** Recompute "used" for one piece of data: record when it became unused, clear when used. */
async function refreshUse(tx: DataTx, id: DataId, now: number): Promise<void> {
  const record = await tx.getRecord(id);
  if (!record) return;
  const count = (await tx.pointersOf(id)).length;
  if (count === 0 && record.unusedSince === undefined) {
    await tx.putRecord({ ...record, unusedSince: now });
  } else if (count > 0 && record.unusedSince !== undefined) {
    const rest = { ...record };
    delete rest.unusedSince;
    await tx.putRecord(rest);
  }
}

/** Item writes with pointer tracking. */
async function applyOps(tx: DataTx, ops: readonly StorageOp[], now: number): Promise<void> {
  const touched = new Set<DataId>();
  for (const o of ops) {
    const itemId = o.op === 'put' ? o.item.id : o.id;
    const old = refsOf(await tx.getItem(o.store, itemId));
    let next = new Map<string, DataId>();
    if (o.op === 'put') {
      next = refsOf(o.item);
      let item = o.item;
      const resolved: DataRefs = {};
      let changed = false;
      for (const [slot, id] of next) {
        const to = await resolveId(tx, id);
        resolved[slot] = to;
        if (to !== id) changed = true;
        next.set(slot, to);
      }
      if (changed) item = { ...item, dataRefs: resolved };
      await tx.putItem(o.store, item);
    } else {
      await tx.deleteItem(o.store, itemId);
    }
    for (const slot of new Set([...old.keys(), ...next.keys()])) {
      const before = old.get(slot);
      const after = next.get(slot);
      if (before === after) continue;
      const key = pointerKey(o.store, itemId, slot);
      if (before !== undefined) {
        await tx.deletePointer(key);
        touched.add(before);
      }
      if (after !== undefined) {
        await tx.putPointer({ key, dataId: after, store: o.store, itemId, slot });
        touched.add(after);
      }
    }
  }
  for (const id of touched) await refreshUse(tx, id, now);
}

/**
 * Reconcile a temporary id with its content id (D13). Returns false when the temporary data
 * is gone (deleted meanwhile or already reconciled).
 */
export async function reconcile(
  tx: DataTx,
  tempId: DataId,
  finalId: DataId,
  now: number,
): Promise<boolean> {
  const record = await tx.getRecord(tempId);
  if (!record) return false;
  if (tempId === finalId) return true;
  const existing = await tx.getRecord(finalId);
  await tx.deleteRecord(tempId);
  if (existing) {
    // Same bytes are already stored: drop the new copy.
    if (existing.blobKey !== record.blobKey) await tx.deleteBlob(record.blobKey);
  } else {
    await tx.putRecord({ ...record, id: finalId });
  }
  for (const p of await tx.pointersOf(tempId)) {
    await tx.putPointer({ ...p, dataId: finalId });
    const item = await tx.getItem(p.store, p.itemId);
    if (item?.dataRefs?.[p.slot] === tempId) {
      await tx.putItem(p.store, { ...item, dataRefs: { ...item.dataRefs, [p.slot]: finalId } });
    }
  }
  for (const a of await tx.aliasesTo(tempId)) await tx.putAlias(a, finalId);
  await tx.putAlias(tempId, finalId);
  await refreshUse(tx, finalId, now);
  return true;
}

function infoOf(record: DataRecord, pointers: number): DataInfo {
  return {
    id: record.id,
    temporary: !isContentId(record.id),
    mimeType: record.mimeType,
    size: record.size,
    createdAt: record.createdAt,
    pointers,
    used: pointers > 0,
    ...(pointers === 0 && record.unusedSince !== undefined && { unusedSince: record.unusedSince }),
  };
}

/** Build the full `StorageApi` on a backend. Starts reconciling temporary data left over. */
export function createStorageApi(backend: DataBackend, options: DataOptions = {}): StorageApi {
  const hasher = options.hasher ?? inThreadHasher;
  const now = options.now ?? Date.now;
  const newId = options.newId ?? newTempId;
  const newBlobKey = options.newBlobKey ?? (() => `k-${crypto.randomUUID()}`);
  let limits: DataLimits = { ...DEFAULT_DATA_LIMITS };
  const pending = new Map<DataId, Promise<DataId>>();

  const schedule = (tempId: DataId, blob: Blob): Promise<DataId> => {
    const job = hasher(blob)
      .then((finalId) => {
        if (!isContentId(finalId)) throw new Error(`Hasher gave no content id: ${finalId}`);
        return backend
          .write((tx) => reconcile(tx, tempId, finalId, now()))
          .then((ok) => {
            if (!ok) throw new DataError('not-found', 'Data was deleted', [tempId]);
            return finalId;
          });
      })
      .finally(() => pending.delete(tempId));
    pending.set(tempId, job);
    job.catch(() => undefined); // failures are reported through `finalId`; retried next start
    return job;
  };

  const startStored = async (tempId: DataId): Promise<DataId | undefined> => {
    const blob = await backend.read(async (tx) => {
      const r = await tx.getRecord(tempId);
      return r && tx.getBlob(r.blobKey);
    });
    if (!blob) return undefined;
    return pending.get(tempId) ?? schedule(tempId, blob);
  };

  const info = async (tx: DataTx, id: DataId) => {
    const record = await tx.getRecord(await resolveId(tx, id));
    return record && { record, info: infoOf(record, (await tx.pointersOf(record.id)).length) };
  };

  const totalOf = async (tx: DataTx) => (await tx.allRecords()).reduce((n, r) => n + r.size, 0);

  const api: StorageApi = {
    schemaVersion: backend.schemaVersion,
    get: <T extends StoredItem>(store: StoreName, id: string) =>
      backend.read(async (tx) => (await tx.getItem(store, id)) as T | undefined),
    put: (store, item) => backend.write((tx) => applyOps(tx, [{ op: 'put', store, item }], now())),
    delete: (store, id) =>
      backend.write((tx) => applyOps(tx, [{ op: 'delete', store, id }], now())),
    list: <T extends StoredItem>(store: StoreName, filter: { pieceId?: string } = {}) =>
      backend.read(async (tx) => (await tx.listItems(store, filter.pieceId)) as T[]),
    bulk: async (ops) => {
      if (ops.length > 0) await backend.write((tx) => applyOps(tx, ops, now()));
    },

    putData: async (blob, opts = {}) => {
      checkLimits(blob.size, 0, limits); // per-file limit before anything is written
      const id = newId();
      const at = now();
      await backend.write(async (tx) => {
        checkLimits(blob.size, await totalOf(tx), limits);
        const blobKey = newBlobKey();
        await tx.putBlob(blobKey, blob);
        await tx.putRecord({
          id,
          blobKey,
          mimeType: opts.mimeType ?? blob.type,
          size: blob.size,
          createdAt: at,
          unusedSince: at,
        });
      });
      schedule(id, blob);
      return id;
    },
    finalId: async (id) => {
      const job = pending.get(id);
      if (job) return job;
      const known = await backend.read(async (tx) => {
        const to = await resolveId(tx, id);
        return (await tx.getRecord(to)) ? to : undefined;
      });
      if (known === undefined) throw new DataError('not-found', 'No such data', [id]);
      if (isContentId(known)) return known;
      const started = pending.get(known) ?? (await startStored(known));
      if (started === undefined) throw new DataError('not-found', 'No such data', [id]);
      return started;
    },
    whenSettled: async () => {
      await startup;
      while (pending.size > 0) await Promise.allSettled([...pending.values()]);
    },
    getData: (id) =>
      backend.read(async (tx) => {
        const found = await info(tx, id);
        if (!found) return undefined;
        const blob = await tx.getBlob(found.record.blobKey);
        return blob && { blob, info: found.info };
      }),
    dataInfo: (id) => backend.read(async (tx) => (await info(tx, id))?.info),
    listData: () =>
      backend.read(async (tx) => {
        const counts = new Map<DataId, number>();
        for (const p of await tx.allPointers())
          counts.set(p.dataId, (counts.get(p.dataId) ?? 0) + 1);
        return (await tx.allRecords()).map((r) => infoOf(r, counts.get(r.id) ?? 0));
      }),
    pointersTo: (id) =>
      backend.read(async (tx) =>
        (await tx.pointersOf(await resolveId(tx, id))).map(({ store, itemId, slot }) => ({
          store,
          itemId,
          slot,
        })),
      ),
    deleteData: async (ids, confirmation) => {
      if (confirmation?.confirmed !== true) {
        throw new DataError('not-confirmed', 'Deleting data needs the user to confirm');
      }
      await backend.write(async (tx) => {
        const records: DataRecord[] = [];
        const missing: DataId[] = [];
        const used: DataId[] = [];
        for (const id of new Set(ids)) {
          const record = await tx.getRecord(await resolveId(tx, id));
          if (!record) missing.push(id);
          else if ((await tx.pointersOf(record.id)).length > 0) used.push(id);
          else if (!records.some((r) => r.id === record.id)) records.push(record);
        }
        if (missing.length > 0) throw new DataError('not-found', 'No such data', missing);
        if (used.length > 0) throw new DataError('in-use', 'Data is still in use', used);
        for (const r of records) {
          await tx.deleteRecord(r.id);
          await tx.deleteBlob(r.blobKey);
          for (const a of await tx.aliasesTo(r.id)) await tx.deleteAlias(a);
        }
      });
    },
    dataLimits: () => ({ ...limits }),
    setDataLimits: (next) => {
      limits = { ...limits, ...next };
    },
    checkRoom: async (size) => {
      checkLimits(size, 0, limits);
      checkLimits(size, await backend.read(totalOf), limits);
    },
    dataSpace: async () => {
      const all = await api.listData();
      const usedBytes = all.filter((d) => d.used).reduce((n, d) => n + d.size, 0);
      const totalBytes = all.reduce((n, d) => n + d.size, 0);
      const limitRoomBytes = Math.max(0, limits.maxDataBytes - totalBytes);
      const { usage, quota } = await backend.estimate();
      const browserRoomBytes =
        usage !== undefined && quota !== undefined ? Math.max(0, quota - usage) : undefined;
      return {
        usedBytes,
        unusedBytes: totalBytes - usedBytes,
        totalBytes,
        limits: { ...limits },
        limitRoomBytes,
        ...(browserRoomBytes !== undefined && { browserRoomBytes }),
        roomLeftBytes: Math.min(limitRoomBytes, browserRoomBytes ?? Infinity),
        status: dataSpaceStatus(totalBytes, limits.maxDataBytes),
      };
    },
    requestPersistent: () => backend.requestPersistent(),
    estimate: () => backend.estimate(),
  };

  // Temporary data left from an earlier session (or upgraded from T05): reconcile it now.
  const startup = backend
    .read((tx) => tx.allRecords())
    .then(async (records) => {
      for (const r of records) {
        if (!isContentId(r.id) && !pending.has(r.id))
          await startStored(r.id).catch(() => undefined);
      }
    })
    .catch(() => undefined);

  return api;
}

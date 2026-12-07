/**
 * Storage API (contract; IndexedDB layer in `idb.ts`, in-memory stub in `stub.ts`, shared rules
 * in `data.ts`). Spec: docs/SPEC.md §7, §13 D9–D14.
 *
 * Two kinds of things are stored:
 * - Items (`StoredItem`) in item stores: small records (settings, presets, takes, tracks).
 * - Data (audio and other content): immutable, stored once, addressed by a content id (D9, D13).
 *   Items point to data by id in their `dataRefs` field; the store tracks those pointers.
 *
 * Data lifecycle: Used (something points to it) → Unused (kept; the time the last pointer was
 * removed is recorded, D10) → Deleted (only through `deleteData` with an explicit user
 * confirmation; used data is refused). Nothing is ever deleted automatically.
 */
import type { DataId } from './contentId';

export type { DataId };

/**
 * Object stores of items. Later tickets add stores. `history` (T27) holds the settings history
 * (safety snapshots and named entries): settings, not data (SPEC §13 D11).
 */
export type StoreName = 'settings' | 'presets' | 'takes' | 'tracks' | 'history';

/**
 * Pointers from an item to data: slot name → data id (e.g. `{ audio: 'c1-…' }`).
 *
 * Writing an item registers its pointers; changing or removing a slot (or deleting the item)
 * removes the pointer. A slot may hold a temporary id (see `putData`): when the content id is
 * known the store rewrites the slot in the same transaction. An item written later with an
 * already reconciled temporary id is stored with the final id instead. A pointer to an id that
 * is not stored (e.g. a restore without audio) is kept as is.
 */
export type DataRefs = Record<string, DataId>;

/** Every stored item has an id. `pieceId` is reserved for the later Pieces feature. */
export interface StoredItem {
  id: string;
  pieceId?: string;
  /** Pointers to data, tracked by the store (see `DataRefs`). */
  dataRefs?: DataRefs;
}

export interface StorageEstimate {
  /** Bytes used / available, when the browser reports them. */
  usage?: number;
  quota?: number;
}

/** One write inside an atomic `bulk` call. */
export type StorageOp =
  | { op: 'put'; store: StoreName; item: StoredItem }
  | { op: 'delete'; store: StoreName; id: string };

/** What the store knows about one stored piece of data. */
export interface DataInfo {
  /** Content id, or a temporary id while the content id is being computed. */
  id: DataId;
  /** True while `id` is temporary. */
  temporary: boolean;
  mimeType: string;
  /** Size in bytes. */
  size: number;
  /** When the data was first stored (ms since epoch). */
  createdAt: number;
  /** Number of pointers (item slots) to this data. */
  pointers: number;
  /** `pointers > 0`. Used data is never offered for deletion. */
  used: boolean;
  /**
   * Unused only: when the last pointer to it was removed (ms since epoch; D10). Data that never
   * had a pointer counts from when it was stored.
   */
  unusedSince?: number;
}

/** One item slot pointing to data. */
export interface DataPointer {
  store: StoreName;
  itemId: string;
  slot: string;
}

/** Limits for data (D12, D14), in bytes. Set from app settings (`settings.ts`). */
export interface DataLimits {
  /** Maximum space for all data together. */
  maxDataBytes: number;
  /** Maximum size of one stored file (and of one import). */
  maxFileBytes: number;
}

/** `ok`; `warn` from about 80 % of the space limit used; `full` when nothing more fits. */
export type DataSpaceStatus = 'ok' | 'warn' | 'full';

/** Data space for the settings screen, the storage meter and the cleanup helper (T29). */
export interface DataSpace {
  /** Bytes of data something points to. */
  usedBytes: number;
  /** Bytes of data nothing points to (kept until the user deletes it). */
  unusedBytes: number;
  /** `usedBytes + unusedBytes`: what counts against the limit. Settings are never counted. */
  totalBytes: number;
  limits: DataLimits;
  /** Room before the space limit (`maxDataBytes - totalBytes`, at least 0). */
  limitRoomBytes: number;
  /** Room the browser still gives (`quota - usage`), when it reports it. */
  browserRoomBytes?: number;
  /** Real room left: the smaller of the two above. */
  roomLeftBytes: number;
  status: DataSpaceStatus;
}

export type DataErrorCode =
  /** The space limit would be passed: refuse, offer the cleanup helper (D12). */
  | 'space-limit'
  /** The file is larger than the per-file limit (D14). */
  | 'file-limit'
  /** Deletion refused: something points to the data. */
  | 'in-use'
  /** No such data. */
  | 'not-found'
  /** Deletion called without the user's confirmation. */
  | 'not-confirmed';

export interface StorageApi {
  /** Browser store layout version after upgrades. */
  readonly schemaVersion: number;
  /** Returns a copy; changing it does not change storage. */
  get<T extends StoredItem>(store: StoreName, id: string): Promise<T | undefined>;
  /** Store an item and register its pointers (`dataRefs`). */
  put<T extends StoredItem>(store: StoreName, item: T): Promise<void>;
  /** Delete an item and remove its pointers (the data itself is kept). */
  delete(store: StoreName, id: string): Promise<void>;
  /** All items, optionally only those of one piece. */
  list<T extends StoredItem>(store: StoreName, filter?: { pieceId?: string }): Promise<T[]>;
  /** Several writes in one transaction: all or none (e.g. "set for all", restore). */
  bulk(ops: readonly StorageOp[]): Promise<void>;

  /**
   * Store data. Resolves with a temporary id at once (after the write); the content id is
   * computed in the background and the data is then reconciled (D13): if that content id is
   * already stored the new copy is dropped and every pointer to the temporary id is re-pointed
   * to it, otherwise the temporary id is replaced by the content id. Pointers and the data are
   * updated in one transaction. Rejects with `DataError` `file-limit` or `space-limit`;
   * nothing is stored then. Edits never change stored data: store the edited content as new data.
   */
  putData(blob: Blob, options?: { mimeType?: string }): Promise<DataId>;
  /**
   * The final content id for an id (temporary or not), waiting for the background hashing if
   * needed. Rejects with `DataError('not-found')` when the data is not stored.
   */
  finalId(id: DataId): Promise<DataId>;
  /** Resolves when no hashing or reconciliation is running. */
  whenSettled(): Promise<void>;
  /** Data and its info. Accepts a temporary id, also after it was reconciled. */
  getData(id: DataId): Promise<{ blob: Blob; info: DataInfo } | undefined>;
  /** Info only. Accepts a temporary id, also after it was reconciled. */
  dataInfo(id: DataId): Promise<DataInfo | undefined>;
  /** Every stored piece of data (cleanup helper, storage meter, backup). */
  listData(): Promise<DataInfo[]>;
  /** Item slots pointing to the data. */
  pointersTo(id: DataId): Promise<DataPointer[]>;
  /**
   * Delete data the user chose and confirmed (cleanup helper, T29). All or none: rejects with
   * `DataError` `in-use` if any id is used, `not-found` if any is missing, `not-confirmed`
   * without `{ confirmed: true }`.
   */
  deleteData(ids: readonly DataId[], confirmation: { confirmed: true }): Promise<void>;
  /** Current limits (defaults until the app sets them from its settings). */
  dataLimits(): DataLimits;
  /** Set the limits (the app does this from the settings `core.storage.*`). */
  setDataLimits(limits: Partial<DataLimits>): void;
  /**
   * Rejects with the `DataError` that `putData` would give for `size` bytes (e.g. to refuse an
   * import or block recording before reading it). Does not reserve room.
   */
  checkRoom(size: number): Promise<void>;
  /** Data space and the real room left. */
  dataSpace(): Promise<DataSpace>;

  /** Ask the browser not to evict our data. Resolves whether it was granted. */
  requestPersistent(): Promise<boolean>;
  /** What the browser reports for the whole site. */
  estimate(): Promise<StorageEstimate>;
}

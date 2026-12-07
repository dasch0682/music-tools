/**
 * Storage API (contract; IndexedDB layer in `idb.ts`, in-memory stub in `stub.ts`). Spec: docs/SPEC.md §7.
 *
 * To be reworked by T26 (#61), SPEC §13 D9: data becomes immutable with content-derived ids,
 * items hold pointers, unused data is deleted only after user confirmation, and a space limit
 * applies (D12), plus a per-file limit (D14); content ids come from background hashing with
 * temporary ids reconciled afterwards (D13). Until then `putBlob`/`deleteBlob` take caller-chosen ids; do not build new
 * features on overwriting or deleting blobs.
 */

/** Object stores. Blobs (audio) live in their own area, see `putBlob`. Later tickets add stores. */
export type StoreName = 'settings' | 'presets' | 'takes' | 'tracks';

/** Every stored item has an id. `pieceId` is reserved for the later Pieces feature. */
export interface StoredItem {
  id: string;
  pieceId?: string;
}

export interface BlobMeta {
  mimeType: string;
  /** Size in bytes. */
  size: number;
  pieceId?: string;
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

export interface StorageApi {
  /** Current schema version after migrations. */
  readonly schemaVersion: number;
  /** Returns a copy; changing it does not change storage. */
  get<T extends StoredItem>(store: StoreName, id: string): Promise<T | undefined>;
  put<T extends StoredItem>(store: StoreName, item: T): Promise<void>;
  delete(store: StoreName, id: string): Promise<void>;
  /** All items, optionally only those of one piece. */
  list<T extends StoredItem>(store: StoreName, filter?: { pieceId?: string }): Promise<T[]>;
  /** Several writes in one transaction: all or none (e.g. "set for all", restore). */
  bulk(ops: readonly StorageOp[]): Promise<void>;
  /** Audio blobs, referenced from items by id (content-derived ids come with T26, D9). */
  putBlob(id: string, blob: Blob, meta?: { pieceId?: string }): Promise<void>;
  getBlob(id: string): Promise<{ blob: Blob; meta: BlobMeta } | undefined>;
  deleteBlob(id: string): Promise<void>;
  listBlobs(): Promise<Array<{ id: string; meta: BlobMeta }>>;
  /** Ask the browser not to evict our data. Resolves whether it was granted. */
  requestPersistent(): Promise<boolean>;
  /** For the storage meter. */
  estimate(): Promise<StorageEstimate>;
}

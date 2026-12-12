/**
 * Storage API (contract; IndexedDB layer in `idb.ts`, in-memory stub in `stub.ts`). Spec:
 * docs/SPEC.md §7. Small records (`StoredItem`) in item stores: settings, presets (memories) and
 * the settings history. Audio data from the removed Recorder and Looper (SPEC §13 D30) stays in
 * the browser's database untouched; nothing reads it.
 */

/** Object stores of items. `history` (T27) holds the settings history. */
export type StoreName = 'settings' | 'presets' | 'history';

/** Every stored item has an id. `pieceId` is reserved for the later Pieces feature. */
export interface StoredItem {
  id: string;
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
  /** Browser store layout version after upgrades. */
  readonly schemaVersion: number;
  /** Returns a copy; changing it does not change storage. */
  get<T extends StoredItem>(store: StoreName, id: string): Promise<T | undefined>;
  put<T extends StoredItem>(store: StoreName, item: T): Promise<void>;
  delete(store: StoreName, id: string): Promise<void>;
  /** All items, optionally only those of one piece. */
  list<T extends StoredItem>(store: StoreName, filter?: { pieceId?: string }): Promise<T[]>;
  /** Several writes in one transaction: all or none (e.g. "set for all", restore). */
  bulk(ops: readonly StorageOp[]): Promise<void>;
  /** Ask the browser not to evict our data. Resolves whether it was granted. */
  requestPersistent(): Promise<boolean>;
  /** What the browser reports for the whole site. */
  estimate(): Promise<StorageEstimate>;
}

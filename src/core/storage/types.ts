/**
 * Storage API (contract only; real IndexedDB layer is T05, #5). Spec: docs/SPEC.md §7.
 */

/** Object stores. Blobs (audio) live in their own area, see `putBlob`. */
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

export interface StorageApi {
  /** Current schema version after migrations. */
  readonly schemaVersion: number;
  get<T extends StoredItem>(store: StoreName, id: string): Promise<T | undefined>;
  put<T extends StoredItem>(store: StoreName, item: T): Promise<void>;
  delete(store: StoreName, id: string): Promise<void>;
  list<T extends StoredItem>(store: StoreName): Promise<T[]>;
  /** Audio blobs, referenced from items by id. */
  putBlob(id: string, blob: Blob, meta?: { pieceId?: string }): Promise<void>;
  getBlob(id: string): Promise<{ blob: Blob; meta: BlobMeta } | undefined>;
  deleteBlob(id: string): Promise<void>;
  listBlobs(): Promise<Array<{ id: string; meta: BlobMeta }>>;
  /** Ask the browser not to evict our data. Resolves whether it was granted. */
  requestPersistent(): Promise<boolean>;
  /** For the storage meter. */
  estimate(): Promise<StorageEstimate>;
}

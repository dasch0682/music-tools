import type { StoredItem, StoreName } from '../storage';

/** Audio entry metadata in a backup file. `pieceId` only appears in files made before T26. */
export interface AudioMeta {
  mimeType: string;
  /** Size in bytes. */
  size: number;
  pieceId?: string;
}

// To be split by SPEC §13 D8: settings and presets move to a versioned settings file with
// history (T27, #62); pieces, takes, tracks and audio to a data backup file restored by adding
// missing ids only (T28, #63). This one-file backup is the T09 state until then.

/** Marker so a file of another app is rejected early. */
export const BACKUP_APP = 'mustrain-backup';

/** Current backup format version. Bump when the layout changes; older versions stay readable. */
export const BACKUP_VERSION = 1;

/** File extension of a backup file. */
export const BACKUP_FILE_EXTENSION = '.mustrain-backup';

/** Item stores that go into a backup, in display order. Audio blobs are a separate part. */
export const BACKUP_STORES: readonly StoreName[] = ['settings', 'presets', 'takes', 'tracks'];

/** A part of a backup that can be restored on its own. */
export type BackupPart = StoreName | 'audio';

export const BACKUP_PARTS: readonly BackupPart[] = [...BACKUP_STORES, 'audio'];

/** What the restore dialog shows before the user confirms. */
export interface BackupInfo {
  /** ISO time the backup was made. */
  createdAt: string;
  /** Storage schema version the backup was made with. */
  schemaVersion: number;
  /** Number of items per part (audio = number of recordings). */
  counts: Record<BackupPart, number>;
  /** Total size of the audio in bytes. */
  audioBytes: number;
}

/** A backup file read and checked, not yet restored. */
export interface Backup {
  info: BackupInfo;
  items: Record<StoreName, StoredItem[]>;
  audio: Array<{ id: string; meta: AudioMeta; blob: Blob }>;
}

export class BackupError extends Error {
  constructor(
    readonly code: 'format' | 'version' | 'save',
    message: string,
  ) {
    super(message);
    this.name = 'BackupError';
  }
}

import type { StoredItem, StoreName } from '../storage';

/** Audio entry metadata in a backup file. `pieceId` only appears in files made before T26. */
export interface AudioMeta {
  mimeType: string;
  /** Size in bytes. */
  size: number;
  pieceId?: string;
}

// Split by SPEC §13 D8: settings and presets are no longer in this file; they travel in the
// settings file (T27, #62, `core/schema`, `core/history`). This file is the data channel:
// takes, tracks and audio. T28 (#63) makes its restore add missing ids only. Files made before
// T27 may still hold settings and presets; they are ignored on reading.

/** Marker so a file of another app is rejected early. */
export const BACKUP_APP = 'mustrain-backup';

/** Current backup format version. Bump when the layout changes; older versions stay readable. */
export const BACKUP_VERSION = 1;

/** File extension of a backup file. */
export const BACKUP_FILE_EXTENSION = '.mustrain-backup';

/** Item stores that go into a backup (data only), in display order. Audio is a separate part. */
export type BackupStore = Extract<StoreName, 'takes' | 'tracks'>;
export const BACKUP_STORES: readonly BackupStore[] = ['takes', 'tracks'];

/** A part of a backup that can be restored on its own. */
export type BackupPart = BackupStore | 'audio';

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
  items: Record<BackupStore, StoredItem[]>;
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

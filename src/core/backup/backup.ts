import type { BlobMeta, StorageApi, StorageOp, StoredItem, StoreName } from '../storage';
import {
  BACKUP_APP,
  BACKUP_FILE_EXTENSION,
  BACKUP_PARTS,
  BACKUP_STORES,
  BACKUP_VERSION,
  BackupError,
  type Backup,
  type BackupPart,
} from './types';

/**
 * Backup and restore (SPEC §7). One file holds every item store and all audio.
 *
 * Layout: 8 bytes magic, 4 bytes (big endian) header length, the header as UTF-8 JSON, then the
 * audio bytes one after the other. The header lists each recording with its offset and length, so
 * audio is never turned into text and is read back one recording at a time.
 */

const MAGIC = 'MUSTBAK\n';
const PREFIX = MAGIC.length + 4;

interface Header {
  app: typeof BACKUP_APP;
  v: number;
  createdAt: string;
  schemaVersion: number;
  items: Record<string, StoredItem[]>;
  audio: Array<{ id: string; meta: BlobMeta; offset: number; length: number }>;
}

/** `mustrain-2026-12-06.mustrain-backup` */
export function backupFileName(date: Date = new Date()): string {
  return `mustrain-${date.toISOString().slice(0, 10)}${BACKUP_FILE_EXTENSION}`;
}

/** Read a blob as bytes (works where `Blob.arrayBuffer` is missing). */
async function bytesOf(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/** Everything in storage, as one file. */
export async function createBackup(storage: StorageApi, now: Date = new Date()): Promise<Blob> {
  const items: Record<string, StoredItem[]> = {};
  for (const store of BACKUP_STORES) items[store] = await storage.list<StoredItem>(store);

  const audio: Header['audio'] = [];
  const bodies: Blob[] = [];
  let offset = 0;
  for (const { id } of await storage.listBlobs()) {
    const found = await storage.getBlob(id);
    if (!found) continue;
    audio.push({ id, meta: found.meta, offset, length: found.blob.size });
    bodies.push(found.blob);
    offset += found.blob.size;
  }

  const header: Header = {
    app: BACKUP_APP,
    v: BACKUP_VERSION,
    createdAt: now.toISOString(),
    schemaVersion: storage.schemaVersion,
    items,
    audio,
  };
  const json = new TextEncoder().encode(JSON.stringify(header));
  const prefix = new Uint8Array(PREFIX);
  prefix.set(new TextEncoder().encode(MAGIC));
  new DataView(prefix.buffer).setUint32(MAGIC.length, json.length);
  return new Blob([prefix, json, ...bodies], { type: 'application/octet-stream' });
}

const fail = (message: string) => new BackupError('format', message);
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';
const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/**
 * Read and check a backup file. Nothing is written. Rejects with `BackupError`: `format` for
 * a file that is not a (complete) backup, `version` for one made by a newer app.
 */
export async function readBackup(file: Blob): Promise<Backup> {
  if (file.size < PREFIX) throw fail('File too short');
  const prefix = await bytesOf(file.slice(0, PREFIX));
  if (new TextDecoder().decode(prefix.subarray(0, MAGIC.length)) !== MAGIC) {
    throw fail('Not a backup file');
  }
  const headerLength = new DataView(prefix.buffer, prefix.byteOffset).getUint32(MAGIC.length);
  const bodyStart = PREFIX + headerLength;
  if (bodyStart > file.size) throw fail('Header is cut off');

  let header: unknown;
  try {
    header = JSON.parse(new TextDecoder().decode(await bytesOf(file.slice(PREFIX, bodyStart))));
  } catch {
    throw fail('Header is not valid');
  }
  if (!isObject(header) || header.app !== BACKUP_APP || !isCount(header.v) || header.v < 1) {
    throw fail('Not a backup file');
  }
  if (header.v > BACKUP_VERSION) throw new BackupError('version', 'Made by a newer version');
  if (
    typeof header.createdAt !== 'string' ||
    !isCount(header.schemaVersion) ||
    !isObject(header.items) ||
    !Array.isArray(header.audio)
  ) {
    throw fail('Header is incomplete');
  }

  const items = {} as Backup['items'];
  for (const store of BACKUP_STORES) {
    const list = header.items[store];
    if (!Array.isArray(list) || !list.every((i) => isObject(i) && typeof i.id === 'string')) {
      throw fail(`Items of ${store} are not valid`);
    }
    items[store] = list as StoredItem[];
  }

  const bodyLength = file.size - bodyStart;
  const audio: Backup['audio'] = [];
  let audioBytes = 0;
  for (const entry of header.audio as unknown[]) {
    if (
      !isObject(entry) ||
      typeof entry.id !== 'string' ||
      !isCount(entry.offset) ||
      !isCount(entry.length) ||
      !isObject(entry.meta) ||
      typeof entry.meta.mimeType !== 'string'
    ) {
      throw fail('Audio list is not valid');
    }
    if (entry.offset + entry.length > bodyLength) throw fail('Audio is cut off');
    const meta = entry.meta as unknown as BlobMeta;
    const start = bodyStart + entry.offset;
    audio.push({
      id: entry.id,
      meta: { ...meta, size: entry.length },
      blob: file.slice(start, start + entry.length, meta.mimeType),
    });
    audioBytes += entry.length;
  }

  return {
    info: {
      createdAt: header.createdAt,
      schemaVersion: header.schemaVersion,
      counts: {
        settings: items.settings.length,
        presets: items.presets.length,
        takes: items.takes.length,
        tracks: items.tracks.length,
        audio: audio.length,
      },
      audioBytes,
    },
    items,
    audio,
  };
}

/**
 * Restore the chosen parts. Each chosen part is replaced: what the file does not hold is removed.
 * NOTE: contradicts SPEC §13 D8 (data restore adds missing ids only); T28 (#63) changes this.
 * Item stores are written in one atomic `bulk`; audio is written before it and stale audio is
 * removed after it, so a failure leaves item data unchanged (audio may be partly written; it is
 * only referenced by id, so extra recordings are harmless). Rejects with `BackupError('save')`.
 * The caller reloads the app afterwards: settings and presets are cached in memory.
 */
export async function restoreBackup(
  storage: StorageApi,
  backup: Backup,
  parts: Iterable<BackupPart>,
): Promise<void> {
  const chosen = new Set<BackupPart>();
  for (const p of parts) if (BACKUP_PARTS.includes(p)) chosen.add(p);
  try {
    if (chosen.has('audio')) {
      for (const a of backup.audio) await storage.putBlob(a.id, a.blob, pieceOf(a.meta));
    }
    const ops: StorageOp[] = [];
    for (const store of BACKUP_STORES) {
      if (!chosen.has(store)) continue;
      const keep = new Set(backup.items[store].map((i) => i.id));
      for (const old of await storage.list<StoredItem>(store)) {
        if (!keep.has(old.id)) ops.push({ op: 'delete', store: store as StoreName, id: old.id });
      }
      for (const item of backup.items[store]) ops.push({ op: 'put', store, item });
    }
    if (ops.length > 0) await storage.bulk(ops);
    if (chosen.has('audio')) {
      const keep = new Set(backup.audio.map((a) => a.id));
      for (const old of await storage.listBlobs()) {
        if (!keep.has(old.id)) await storage.deleteBlob(old.id);
      }
    }
  } catch (e) {
    throw new BackupError('save', e instanceof Error ? e.message : 'Could not restore');
  }
}

const pieceOf = (meta: BlobMeta) =>
  meta.pieceId === undefined ? undefined : { pieceId: meta.pieceId };

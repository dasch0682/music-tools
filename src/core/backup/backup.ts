import type { StorageApi, StorageOp, StoredItem } from '../storage';
import {
  BACKUP_APP,
  BACKUP_FILE_EXTENSION,
  BACKUP_PARTS,
  BACKUP_STORES,
  BACKUP_VERSION,
  BackupError,
  type AudioMeta,
  type Backup,
  type BackupPart,
} from './types';

/**
 * Data backup and restore (SPEC §7). One file holds the data item stores (takes, tracks) and all
 * audio; never settings or presets (T27).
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
  audio: Array<{ id: string; meta: AudioMeta; offset: number; length: number }>;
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

/** All data (takes, tracks, audio), as one file. Never settings or presets. */
export async function createBackup(storage: StorageApi, now: Date = new Date()): Promise<Blob> {
  const items: Record<string, StoredItem[]> = {};
  for (const store of BACKUP_STORES) items[store] = await storage.list<StoredItem>(store);

  const audio: Header['audio'] = [];
  const bodies: Blob[] = [];
  let offset = 0;
  for (const { id } of await storage.listData()) {
    const found = await storage.getData(id);
    if (!found) continue;
    const meta = { mimeType: found.info.mimeType, size: found.info.size };
    audio.push({ id: found.info.id, meta, offset, length: found.blob.size });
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
    const meta = entry.meta as unknown as AudioMeta;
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

/** What a restore did, per part: ids added, and ids already present (left untouched). */
export interface RestoreResult {
  added: Record<BackupPart, number>;
  skipped: Record<BackupPart, number>;
}

/**
 * Restore the chosen parts by ADDING the ids that are missing (SPEC §13 D8, D9). Nothing is ever
 * deleted, replaced or changed: an id that is already stored is left exactly as it is, whatever
 * the file holds for it. Settings, presets and history are never read or written. Audio is
 * stored as new data (it gets its content id; the data limits apply). Audio is written before
 * the items (one atomic `bulk`), so a failure leaves the item stores unchanged; audio already
 * added stays (added data is harmless). Rejects with `BackupError('save')`, also when the data
 * limits refuse the audio. The caller reloads the app afterwards.
 */
export async function restoreBackup(
  storage: StorageApi,
  backup: Backup,
  parts: Iterable<BackupPart>,
): Promise<RestoreResult> {
  const chosen = new Set<BackupPart>();
  for (const p of parts) if (BACKUP_PARTS.includes(p)) chosen.add(p);
  const added = { takes: 0, tracks: 0, audio: 0 } satisfies Record<BackupPart, number>;
  const skipped = { takes: 0, tracks: 0, audio: 0 } satisfies Record<BackupPart, number>;
  try {
    if (chosen.has('audio')) {
      const seen = new Set<string>();
      for (const a of backup.audio) {
        if (seen.has(a.id) || (await storage.dataInfo(a.id))) {
          skipped.audio++;
          continue;
        }
        seen.add(a.id);
        await storage.putData(a.blob, { mimeType: a.meta.mimeType });
        added.audio++;
      }
      await storage.whenSettled();
    }
    const ops: StorageOp[] = [];
    for (const store of BACKUP_STORES) {
      if (!chosen.has(store)) continue;
      const have = new Set((await storage.list<StoredItem>(store)).map((i) => i.id));
      for (const item of backup.items[store]) {
        if (have.has(item.id)) {
          skipped[store]++;
          continue;
        }
        have.add(item.id);
        ops.push({ op: 'put', store, item });
        added[store]++;
      }
    }
    if (ops.length > 0) await storage.bulk(ops);
  } catch (e) {
    throw new BackupError('save', e instanceof Error ? e.message : 'Could not restore');
  }
  return { added, skipped };
}

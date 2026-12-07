/**
 * Saved takes (SPEC §7, §9 Recorder, §13 D9). A take is a small item in the `takes` store that
 * points to its audio by data id (`dataRefs.audio`); it never holds the bytes. Editing a take's
 * name or note changes the item only. An audio edit (the Player's "save loop as new clip") is
 * stored as NEW data and gets a NEW take; the original take and its audio stay as they are.
 * Deleting a take removes its pointer only: the audio becomes unused and is kept until the user
 * deletes it in the cleanup helper (never automatically).
 */
import type { DataId, StorageApi, StoredItem } from '../../core/storage';
import { extensionFor } from './format';

export const TAKES_STORE = 'takes';
/** The `dataRefs` slot holding a take's audio. */
export const AUDIO_SLOT = 'audio';

export interface Take extends StoredItem {
  id: string;
  name: string;
  note: string;
  /** When it was recorded or made (ms since epoch). */
  createdAt: number;
  /** Measured while recording; absent for clips and takes from elsewhere. */
  durationSeconds?: number;
  mimeType?: string;
  /** The take this clip was cut from (edits, D9). */
  fromTakeId?: string;
  dataRefs: { [AUDIO_SLOT]: DataId };
}

/** A new item id. */
export function newTakeId(now: number = Date.now(), random: () => number = Math.random): string {
  const tail = Math.floor(random() * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
  return `take-${now.toString(36)}-${tail}`;
}

/**
 * A stored item read as a take. Items from a restore or older versions may miss fields; they get
 * safe values. Items with no audio pointer are not takes (undefined).
 */
export function toTake(item: StoredItem & Record<string, unknown>): Take | undefined {
  const audio = item.dataRefs?.[AUDIO_SLOT];
  if (typeof audio !== 'string' || audio === '') return undefined;
  const take: Take = {
    ...item,
    id: item.id,
    name: typeof item.name === 'string' ? item.name : '',
    note: typeof item.note === 'string' ? item.note : '',
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
    dataRefs: { ...item.dataRefs, [AUDIO_SLOT]: audio },
  };
  if (typeof item.durationSeconds !== 'number') delete take.durationSeconds;
  if (typeof item.mimeType !== 'string') delete take.mimeType;
  return take;
}

/** Newest first; same date by id, so the order is stable. */
export function sortTakes(takes: readonly Take[]): Take[] {
  return [...takes].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

type TakeStorage = Pick<StorageApi, 'list' | 'put' | 'delete' | 'putData' | 'get'>;

export async function listTakes(storage: Pick<StorageApi, 'list'>): Promise<Take[]> {
  const items = await storage.list<StoredItem & Record<string, unknown>>(TAKES_STORE);
  return sortTakes(items.map(toTake).filter((t): t is Take => t !== undefined));
}

export interface NewTake {
  name: string;
  note?: string;
  createdAt?: number;
  durationSeconds?: number;
  fromTakeId?: string;
}

/** A take pointing to data that is already stored. */
export async function addTake(
  storage: Pick<StorageApi, 'put'>,
  audio: DataId,
  meta: NewTake & { mimeType?: string },
  id: string = newTakeId(),
): Promise<Take> {
  const take: Take = {
    id,
    name: meta.name,
    note: meta.note ?? '',
    createdAt: meta.createdAt ?? Date.now(),
    dataRefs: { [AUDIO_SLOT]: audio },
  };
  if (meta.durationSeconds !== undefined) take.durationSeconds = meta.durationSeconds;
  if (meta.mimeType) take.mimeType = meta.mimeType;
  if (meta.fromTakeId) take.fromTakeId = meta.fromTakeId;
  await storage.put(TAKES_STORE, take);
  return take;
}

/**
 * Store a recording as data (temporary id at once, content id later, D13) and add a take that
 * points to it. Rejects with the store's `DataError` (`file-limit`, `space-limit`) and then
 * stores nothing.
 */
export async function saveRecording(
  storage: Pick<TakeStorage, 'put' | 'putData'>,
  blob: Blob,
  meta: NewTake,
): Promise<Take> {
  const mimeType = blob.type;
  const audio = await storage.putData(blob, mimeType ? { mimeType } : undefined);
  return addTake(storage, audio, { ...meta, ...(mimeType ? { mimeType } : {}) });
}

/** Change a take's name and note. The audio pointer is not changed. */
export async function updateTake(
  storage: Pick<StorageApi, 'get' | 'put'>,
  id: string,
  changes: { name?: string; note?: string },
): Promise<Take | undefined> {
  const stored = await storage.get<StoredItem & Record<string, unknown>>(TAKES_STORE, id);
  const take = stored ? toTake(stored) : undefined;
  if (!take) return undefined;
  const next: Take = {
    ...take,
    ...(changes.name !== undefined ? { name: changes.name } : {}),
    ...(changes.note !== undefined ? { note: changes.note } : {}),
  };
  await storage.put(TAKES_STORE, next);
  return next;
}

/** Remove a take. Its audio is kept (unused) until the user deletes it in the cleanup helper. */
export function deleteTake(storage: Pick<StorageApi, 'delete'>, id: string): Promise<void> {
  return storage.delete(TAKES_STORE, id);
}

/** A file name for export: the take's name made safe, with the extension of its type. */
export function exportFileName(name: string, mimeType: string, fallback = 'recording'): string {
  const printable = [...name.normalize('NFC')]
    .map((c) => (c.charCodeAt(0) < 32 ? ' ' : c))
    .join('');
  const safe = printable
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
  return `${safe || fallback}.${extensionFor(mimeType)}`;
}

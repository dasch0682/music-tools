/**
 * Looper tracks (SPEC §7, §9 Looper, §13 D9, D13, D14). A track is a small item in the `tracks`
 * store that points to its audio by data id (`dataRefs.audio`); it never holds the bytes.
 *
 * - Import: the file is checked against the per-file and data space limits BEFORE it is read
 *   (`checkRoom`, by its size) and refused with the store's `DataError` (`file-limit`,
 *   `space-limit`); nothing is stored then. Otherwise it is stored as data (temporary id at once,
 *   content id after hashing, D13). The same bytes are stored once: importing a file that is
 *   already in the list selects that track instead of adding a second one.
 * - Edits are non-destructive: the Player's "save loop as new clip" stores NEW data, and a NEW
 *   track points to it; the original track and its audio stay as they are.
 * - Removing a track removes its pointer only: the audio becomes unused and is kept until the
 *   user deletes it in the cleanup helper (never automatically).
 */
import { storeNew } from '../../core/player';
import type { DataId, StorageApi, StoredItem } from '../../core/storage';

export const TRACKS_STORE = 'tracks';
/** The `dataRefs` slot holding a track's audio. */
export const AUDIO_SLOT = 'audio';

export interface Track extends StoredItem {
  id: string;
  name: string;
  /** When it was imported or made (ms since epoch). */
  createdAt: number;
  mimeType?: string;
  /** The track this loop was cut from (edits, D9). */
  fromTrackId?: string;
  dataRefs: { [AUDIO_SLOT]: DataId };
}

/** A new item id. */
export function newTrackId(now: number = Date.now(), random: () => number = Math.random): string {
  const tail = Math.floor(random() * 36 ** 6)
    .toString(36)
    .padStart(6, '0');
  return `track-${now.toString(36)}-${tail}`;
}

/**
 * Whether a picked file can be imported: an audio or video file (the audio track of a video is
 * used). Files the system gives no type are tried (the Player says when it cannot play them).
 */
export function isImportable(file: { type: string }): boolean {
  return file.type === '' || /^(audio|video)\//i.test(file.type);
}

/** A track name from a file name: without folders and extension, spaces tidied. */
export function nameFromFile(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  return stem.replace(/[_\s]+/g, ' ').trim().slice(0, 120);
}

/**
 * A stored item read as a track. Items from a restore or older versions may miss fields; they
 * get safe values. Items with no audio pointer are not tracks (undefined).
 */
export function toTrack(item: StoredItem & Record<string, unknown>): Track | undefined {
  const audio = item.dataRefs?.[AUDIO_SLOT];
  if (typeof audio !== 'string' || audio === '') return undefined;
  const track: Track = {
    ...item,
    id: item.id,
    name: typeof item.name === 'string' ? item.name : '',
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
    dataRefs: { ...item.dataRefs, [AUDIO_SLOT]: audio },
  };
  if (typeof item.mimeType !== 'string') delete track.mimeType;
  if (typeof item.fromTrackId !== 'string') delete track.fromTrackId;
  return track;
}

/** Newest first; same date by id, so the order is stable. */
export function sortTracks(tracks: readonly Track[]): Track[] {
  return [...tracks].sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
}

export async function listTracks(storage: Pick<StorageApi, 'list'>): Promise<Track[]> {
  const items = await storage.list<StoredItem & Record<string, unknown>>(TRACKS_STORE);
  return sortTracks(items.map(toTrack).filter((t): t is Track => t !== undefined));
}

export interface NewTrack {
  name: string;
  createdAt?: number;
  mimeType?: string;
  fromTrackId?: string;
}

/** A track pointing to data that is already stored. */
export async function addTrack(
  storage: Pick<StorageApi, 'put'>,
  audio: DataId,
  meta: NewTrack,
  id: string = newTrackId(),
): Promise<Track> {
  const track: Track = {
    id,
    name: meta.name,
    createdAt: meta.createdAt ?? Date.now(),
    dataRefs: { [AUDIO_SLOT]: audio },
  };
  if (meta.mimeType) track.mimeType = meta.mimeType;
  if (meta.fromTrackId) track.fromTrackId = meta.fromTrackId;
  await storage.put(TRACKS_STORE, track);
  return track;
}

export interface TrackResult {
  track: Track;
  /** True when a track already pointed to the same content: no new track was added. */
  existing: boolean;
}

type TrackStorage = Pick<StorageApi, 'list' | 'put' | 'finalId'>;

/**
 * A track for data that is already stored (an import, or a hand-off such as "Open in looper"
 * from a recorder take). Waits for the content id (D13); when a track already points to it,
 * that track is returned and nothing is added.
 */
export async function trackForData(
  storage: TrackStorage,
  audio: DataId,
  meta: NewTrack,
): Promise<TrackResult> {
  const id = await storage.finalId(audio).catch(() => audio);
  const found = (await listTracks(storage)).find((t) => t.dataRefs[AUDIO_SLOT] === id);
  if (found) return { track: found, existing: true };
  return { track: await addTrack(storage, id, meta), existing: false };
}

/**
 * Import a picked file: refused by size before it is read (`DataError` `file-limit` or
 * `space-limit`, nothing stored), otherwise stored once by content id and pointed to by a track.
 */
export async function importTrack(
  storage: TrackStorage & Pick<StorageApi, 'checkRoom' | 'putData'>,
  file: Blob,
  meta: Omit<NewTrack, 'mimeType' | 'fromTrackId'>,
): Promise<TrackResult> {
  const audio = await storeNew(storage, file);
  return trackForData(storage, audio, { ...meta, ...(file.type ? { mimeType: file.type } : {}) });
}

/** Remove a track. Its audio is kept (unused) until the user deletes it in the cleanup helper. */
export function deleteTrack(storage: Pick<StorageApi, 'delete'>, id: string): Promise<void> {
  return storage.delete(TRACKS_STORE, id);
}

/**
 * The Player and the data store (SPEC §7, §13 D9, D12–D14).
 *
 * - The Player plays a source: stored data, named by its id (a pointer; the bytes stay in the
 *   store), or a file the user picked that is not stored (an import before it is saved).
 * - The Player never stores bytes in an item and never changes stored data. An edit (e.g.
 *   "save the A–B loop") stores the result as NEW data and returns its id; the original stays.
 *   The caller (Recorder, Looper) points an item at the new id.
 * - Writes go through the store's limits: over the per-file limit or the data space limit they
 *   are refused (`DataError` `file-limit` / `space-limit`) and nothing is stored or deleted.
 */
import { DataError, type DataId, type StorageApi } from '../storage';
import { clampTime, type LoopRange } from './loop';

/** What the Player plays. */
export type PlayerSource =
  /** Stored data (a recording, a saved track), by id; a temporary id works too (D13). */
  | { kind: 'data'; id: DataId }
  /** A picked file that is not stored (yet). */
  | { kind: 'file'; file: Blob };

export interface OpenedSource {
  blob: Blob;
  mimeType: string;
  /** The data id when the source is stored data. */
  id?: DataId;
}

/** The bytes to play. Stored data that is missing rejects with `DataError('not-found')`. */
export async function openSource(
  storage: Pick<StorageApi, 'getData'> | undefined,
  source: PlayerSource,
): Promise<OpenedSource> {
  if (source.kind === 'file') return { blob: source.file, mimeType: source.file.type };
  const found = await storage?.getData(source.id);
  if (!found) throw new DataError('not-found', 'No such data', [source.id]);
  return { blob: found.blob, mimeType: found.info.mimeType, id: source.id };
}

/**
 * Store new data (an import or an edit) and return its id. Checks the room first, so nothing
 * is written when it does not fit; never replaces or deletes existing data.
 */
export async function storeNew(
  storage: Pick<StorageApi, 'checkRoom' | 'putData'>,
  blob: Blob,
): Promise<DataId> {
  await storage.checkRoom(blob.size);
  return storage.putData(blob, { mimeType: blob.type });
}

/** The samples between `from` and `to` seconds of each channel (copies). */
export function sliceChannels(
  channels: readonly Float32Array[],
  sampleRate: number,
  range: LoopRange,
): Float32Array[] {
  const length = channels.reduce((n, c) => Math.max(n, c.length), 0);
  const duration = sampleRate > 0 ? length / sampleRate : 0;
  const from = Math.round(clampTime(range.a, duration) * sampleRate);
  const to = Math.round(clampTime(range.b, duration) * sampleRate);
  return channels.map((c) => c.slice(from, Math.max(from, to)));
}

const WAV_HEADER_BYTES = 44;

/** Size in bytes of the WAV file `encodeWav` makes (to check the limits before encoding). */
export function wavSize(channels: number, frames: number): number {
  return WAV_HEADER_BYTES + channels * frames * 2;
}

/** 16-bit PCM WAV (`audio/wav`) of the channels, interleaved. Pure. */
export function encodeWav(channels: readonly Float32Array[], sampleRate: number): Blob {
  const count = Math.max(1, channels.length);
  const frames = channels.reduce((n, c) => Math.max(n, c.length), 0);
  const buffer = new ArrayBuffer(wavSize(count, frames));
  const view = new DataView(buffer);
  const text = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(at + i, s.charCodeAt(i));
  };
  const rate = Math.round(sampleRate);
  text(0, 'RIFF');
  view.setUint32(4, buffer.byteLength - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, count, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * count * 2, true);
  view.setUint16(32, count * 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, frames * count * 2, true);
  let at = WAV_HEADER_BYTES;
  for (let f = 0; f < frames; f++) {
    for (let c = 0; c < count; c++) {
      const v = Math.max(-1, Math.min(1, channels[c]?.[f] ?? 0));
      view.setInt16(at, v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff), true);
      at += 2;
    }
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Edit "keep the A–B loop": decodes the source, cuts the loop out, and stores it as NEW data
 * (16-bit WAV). Returns the new id; the source data is not changed. The room is checked before
 * encoding, so an edit over the limits is refused (`DataError`) before anything is written.
 */
export async function saveLoopAsNew(
  storage: Pick<StorageApi, 'checkRoom' | 'putData'>,
  decode: (blob: Blob) => Promise<{ sampleRate: number; channels: Float32Array[] }>,
  blob: Blob,
  loop: LoopRange,
): Promise<DataId> {
  const decoded = await decode(blob);
  const part = sliceChannels(decoded.channels, decoded.sampleRate, loop);
  const frames = part.reduce((n, c) => Math.max(n, c.length), 0);
  await storage.checkRoom(wavSize(Math.max(1, part.length), frames));
  return storeNew(storage, encodeWav(part, decoded.sampleRate));
}

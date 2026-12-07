/**
 * Content ids (SPEC §7 "Immutable data", §13 D13).
 *
 * A final content id is derived from the file size plus SHA-256 hashes of the file's parts:
 *
 *   root = SHA-256( "mustrain-c1" | size as 8-byte big-endian | SHA-256(part 1) | SHA-256(part 2) | … )
 *   id   = "c1-" + size (decimal) + "-" + base64url(root)          (43 characters of hash)
 *
 * Parts are `CHUNK_BYTES` long (the last one may be shorter; an empty file has no parts). Only one
 * part is in memory at a time, so hashing is memory-bounded. The same bytes always give the same
 * id; a final id never changes. `c1` is the id version: a different part size or hash would need
 * a new prefix (ids made with `c1` stay valid for good).
 *
 * Any other id of stored data is a temporary id: one made by `newTempId()` (`t-<uuid>`) while the
 * content id is being computed, or an id of data stored before content ids existed (T05).
 */

/** Part size of the chunked hash (4 MiB). Part of the `c1` id format: never change it. */
export const CHUNK_BYTES = 4 * 1024 * 1024;

const ID_VERSION = 'c1';
const DOMAIN = new TextEncoder().encode('mustrain-c1');
const CONTENT_ID = /^c1-(0|[1-9][0-9]*)-[A-Za-z0-9_-]{43}$/;

export type DataId = string;

/** A function that computes the final content id of a blob. */
export type Hasher = (blob: Blob) => Promise<DataId>;

export const isContentId = (id: string): boolean => CONTENT_ID.test(id);

/** Every stored id that is not a final content id is temporary. */
export const isTempId = (id: string): boolean => !isContentId(id);

/** Byte size encoded in a content id, or `undefined` for a temporary id. */
export function sizeOfContentId(id: string): number | undefined {
  const m = CONTENT_ID.exec(id);
  return m?.[1] === undefined ? undefined : Number(m[1]);
}

/** A new temporary id (random; only used until the content id is known). */
export function newTempId(): DataId {
  return `t-${crypto.randomUUID()}`;
}

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Combine the size and the part digests into the content id. */
export async function contentIdFromParts(
  size: number,
  partDigests: readonly ArrayBuffer[],
  subtle: SubtleCrypto = crypto.subtle,
): Promise<DataId> {
  const buf = new Uint8Array(DOMAIN.length + 8 + 32 * partDigests.length);
  buf.set(DOMAIN, 0);
  new DataView(buf.buffer).setBigUint64(DOMAIN.length, BigInt(size));
  partDigests.forEach((d, i) => buf.set(new Uint8Array(d), DOMAIN.length + 8 + 32 * i));
  const root = new Uint8Array(await subtle.digest('SHA-256', buf));
  return `${ID_VERSION}-${size}-${base64url(root)}`;
}

/** Read a slice of a blob (works where `Blob.arrayBuffer` is missing). */
async function read(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * The content id of a blob, hashing one part at a time (memory-bounded: at most one part of
 * `chunkBytes` plus 32 bytes per part are held). `chunkBytes` is only for benchmarks: ids are
 * defined with `CHUNK_BYTES`.
 */
export async function hashChunked(
  blob: Blob,
  chunkBytes: number = CHUNK_BYTES,
  subtle: SubtleCrypto = crypto.subtle,
): Promise<DataId> {
  const digests: ArrayBuffer[] = [];
  for (let start = 0; start < blob.size; start += chunkBytes) {
    const part = await read(blob.slice(start, Math.min(start + chunkBytes, blob.size)));
    digests.push(await subtle.digest('SHA-256', part));
  }
  return contentIdFromParts(blob.size, digests, subtle);
}

/**
 * Benchmark only: SHA-256 of the whole file at once (needs the whole file in memory). Returns
 * hex; it is not a content id.
 */
export async function hashPlain(blob: Blob, subtle: SubtleCrypto = crypto.subtle): Promise<string> {
  const d = new Uint8Array(await subtle.digest('SHA-256', await read(blob)));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Hash on the calling thread (async; used where workers are missing, and in tests). */
export const inThreadHasher: Hasher = (blob) => hashChunked(blob);

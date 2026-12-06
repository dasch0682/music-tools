import { SHARE_APP, SHARE_VERSION, ShareError, type SharePayload } from './types';

/**
 * Link text: `<version>.<method>.<base64url>`. Method `z` = deflate-raw compressed JSON (browser
 * CompressionStream), `r` = plain JSON, used only when the browser has no CompressionStream.
 * The text goes in the URL fragment (`#share=…`), which the browser never sends to a server.
 */

/** Largest decoded payload accepted (bytes); guards against decompression bombs. */
export const MAX_DECODED_BYTES = 256 * 1024;

export const FRAGMENT_KEY = 'share';

const hasStreams = () =>
  typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new ShareError('format', 'Not base64url');
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
  limit: number,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  void writer.write(bytes as BufferSource).catch(() => undefined);
  void writer.close().catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > limit) {
      void reader.cancel().catch(() => undefined);
      throw new ShareError('size', 'Payload too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** Payload to link text. */
export async function encodePayload(payload: SharePayload): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(payload));
  if (hasStreams()) {
    const z = await pipe(json, new CompressionStream('deflate-raw'), Number.MAX_SAFE_INTEGER);
    return `${SHARE_VERSION}.z.${toBase64Url(z)}`;
  }
  return `${SHARE_VERSION}.r.${toBase64Url(json)}`;
}

/** Link text to the parsed (not yet validated) payload. Throws `ShareError`. */
export async function decodePayload(text: string): Promise<unknown> {
  const m = /^(\d+)\.([zr])\.([A-Za-z0-9_-]*)$/.exec(text.trim());
  if (!m) throw new ShareError('format', 'Not a share link');
  if (Number(m[1]) > SHARE_VERSION) throw new ShareError('version', 'Newer format');
  let bytes: Uint8Array;
  try {
    bytes = fromBase64Url(m[3] ?? '');
    if (m[2] === 'z') {
      if (!hasStreams()) throw new ShareError('format', 'Cannot decompress here');
      bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_DECODED_BYTES);
    } else if (bytes.length > MAX_DECODED_BYTES) {
      throw new ShareError('size', 'Payload too large');
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as unknown;
  } catch (e) {
    if (e instanceof ShareError) throw e;
    throw new ShareError('format', 'Damaged share data');
  }
}

/** Full link for a payload: `<origin><base>#share=<text>`. */
export async function buildLink(payload: SharePayload, baseUrl: string): Promise<string> {
  return `${baseUrl.split('#')[0] ?? ''}#${FRAGMENT_KEY}=${await encodePayload(payload)}`;
}

/** The share text inside a link, a bare fragment or the text itself; undefined if none. */
export function extractShareText(input: string): string | undefined {
  const s = input.trim();
  const m = new RegExp(`(?:^|[#&?])${FRAGMENT_KEY}=([A-Za-z0-9._-]+)`).exec(s);
  if (m) return m[1];
  return /^\d+\.[zr]\.[A-Za-z0-9_-]*$/.test(s) ? s : undefined;
}

export { SHARE_APP };

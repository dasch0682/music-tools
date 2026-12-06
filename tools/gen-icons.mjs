#!/usr/bin/env node
// Generates the placeholder app icons in public/icons/ (a note on a dark square). No dependencies.
// Run: node tools/gen-icons.mjs. The PNGs are committed; re-run only to change the design.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const BG = [0x0f, 0x11, 0x15];
const FG = [0x93, 0xb4, 0xff];

function crc32(buf) {
  let c;
  let crc = 0xffffffff;
  for (const byte of buf) {
    c = (crc ^ byte) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** `scale` shrinks the drawing toward the centre (maskable icons need a safe zone). */
function png(size, scale) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      // Coordinates in a unit square, zoomed around the centre.
      const u = (x / size - 0.5) / scale + 0.5;
      const v = (y / size - 0.5) / scale + 0.5;
      const head = ((u - 0.4) / 0.17) ** 2 + ((v - 0.7) / 0.12) ** 2 <= 1;
      const stem = u >= 0.54 && u <= 0.6 && v >= 0.25 && v <= 0.7;
      const flag = u >= 0.6 && u <= 0.74 && v >= 0.25 && v <= 0.36;
      const px = head || stem || flag ? FG : BG;
      raw.set(px, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'icon-192.png'), png(192, 1));
writeFileSync(join(out, 'icon-512.png'), png(512, 1));
writeFileSync(join(out, 'icon-maskable-512.png'), png(512, 0.7));
writeFileSync(join(out, 'apple-touch-icon.png'), png(180, 1));

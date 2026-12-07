import type { FeedbackScreenshot } from './types';

/** Image types accepted as a screenshot. */
export const SCREENSHOT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
/** Largest screenshot, in bytes. A chosen starting value, not measured. */
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024;

export type ScreenshotCheck = { ok: true } | { ok: false; reason: 'type' | 'size' };

export function checkScreenshot(file: { type: string; size: number }): ScreenshotCheck {
  if (!(SCREENSHOT_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, reason: 'type' };
  }
  if (file.size > MAX_SCREENSHOT_BYTES) return { ok: false, reason: 'size' };
  return { ok: true };
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/** Reads a picked file into a screenshot record. The caller has run `checkScreenshot`. */
export async function readScreenshot(file: File): Promise<FeedbackScreenshot> {
  return {
    name: file.name,
    type: file.type,
    size: file.size,
    data: bytesToBase64(new Uint8Array(await file.arrayBuffer())),
  };
}

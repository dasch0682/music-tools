/**
 * Recording format (SPEC §9 Recorder, §13 D14): the best available compression, chosen by
 * feature detection with `MediaRecorder.isTypeSupported`. Pure: the check is passed in.
 *
 * Order: Opus (WebM, then Ogg), then AAC in MP4 (saved and exported as `.m4a`). If the browser
 * supports none of them, it records in its own default format (`mimeType` left empty). Which
 * browsers support which type is NOT verified here: the e2e test reports what desktop Chromium
 * says, other browsers are unknown until tested.
 */

export type RecordingCodec = 'opus' | 'aac' | 'default';

export interface RecordingFormat {
  /** Asked from `MediaRecorder`; empty = the browser's own default. */
  mimeType: string;
  codec: RecordingCodec;
}

/** Candidates, best first. */
export const FORMAT_CANDIDATES: readonly RecordingFormat[] = [
  { mimeType: 'audio/webm;codecs=opus', codec: 'opus' },
  { mimeType: 'audio/ogg;codecs=opus', codec: 'opus' },
  { mimeType: 'audio/mp4;codecs=mp4a.40.2', codec: 'aac' },
  { mimeType: 'audio/mp4', codec: 'aac' },
];

/** The browser's default when no candidate is supported. */
export const DEFAULT_FORMAT: RecordingFormat = { mimeType: '', codec: 'default' };

/**
 * Bit rate asked from `MediaRecorder` (`audioBitsPerSecond`), bits per second. 128 kbps: a
 * common rate for music at good quality with both Opus and AAC, and the rate SPEC §13 D14 uses
 * for its arithmetic (5 MB ≈ 5 minutes). Browsers treat it as a target, not a promise.
 */
export const RECORDING_BITRATE = 128_000;

/** First supported candidate; the browser default when none is (or the check throws). */
export function chooseFormat(isTypeSupported: (type: string) => boolean): RecordingFormat {
  for (const candidate of FORMAT_CANDIDATES) {
    try {
      if (isTypeSupported(candidate.mimeType)) return candidate;
    } catch {
      // A broken check counts as "not supported".
    }
  }
  return DEFAULT_FORMAT;
}

/** Which candidates the browser says it supports (for the PR report and diagnostics). */
export function supportedTypes(isTypeSupported: (type: string) => boolean): string[] {
  return FORMAT_CANDIDATES.map((c) => c.mimeType).filter((type) => {
    try {
      return isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

/** File extension (without the dot) for a recorded MIME type; `audio/mp4` is saved as m4a. */
export function extensionFor(mimeType: string): string {
  const base = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  switch (base) {
    case 'audio/webm':
    case 'video/webm':
      return 'webm';
    case 'audio/ogg':
      return 'ogg';
    case 'audio/mp4':
    case 'video/mp4':
    case 'audio/x-m4a':
      return 'm4a';
    case 'audio/aac':
      return 'aac';
    case 'audio/wav':
    case 'audio/wave':
    case 'audio/x-wav':
      return 'wav';
    case 'audio/mpeg':
      return 'mp3';
    default:
      return 'audio';
  }
}

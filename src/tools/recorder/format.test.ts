import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMAT,
  FORMAT_CANDIDATES,
  RECORDING_BITRATE,
  chooseFormat,
  extensionFor,
  supportedTypes,
} from './format';

const only =
  (...types: string[]) =>
  (type: string) =>
    types.includes(type);

describe('recording format (SPEC §13 D14)', () => {
  it('prefers Opus when the browser supports it', () => {
    const all = (type: string) => FORMAT_CANDIDATES.some((c) => c.mimeType === type);
    expect(chooseFormat(all)).toEqual({ mimeType: 'audio/webm;codecs=opus', codec: 'opus' });
    expect(chooseFormat(only('audio/ogg;codecs=opus', 'audio/mp4'))).toMatchObject({
      codec: 'opus',
      mimeType: 'audio/ogg;codecs=opus',
    });
  });

  it('falls back to AAC in MP4 when there is no Opus', () => {
    expect(chooseFormat(only('audio/mp4;codecs=mp4a.40.2', 'audio/mp4'))).toEqual({
      mimeType: 'audio/mp4;codecs=mp4a.40.2',
      codec: 'aac',
    });
    expect(chooseFormat(only('audio/mp4'))).toEqual({ mimeType: 'audio/mp4', codec: 'aac' });
  });

  it('uses the browser default when nothing is supported or the check throws', () => {
    expect(chooseFormat(() => false)).toEqual(DEFAULT_FORMAT);
    expect(
      chooseFormat(() => {
        throw new Error('broken');
      }),
    ).toEqual(DEFAULT_FORMAT);
  });

  it('lists the supported candidates', () => {
    expect(supportedTypes(only('audio/mp4', 'audio/webm;codecs=opus'))).toEqual([
      'audio/webm;codecs=opus',
      'audio/mp4',
    ]);
  });

  it('asks for 128 kbps', () => {
    expect(RECORDING_BITRATE).toBe(128_000);
  });

  it('maps recorded types to file extensions (MP4 audio as m4a)', () => {
    expect(extensionFor('audio/webm;codecs=opus')).toBe('webm');
    expect(extensionFor('audio/ogg; codecs=opus')).toBe('ogg');
    expect(extensionFor('audio/mp4;codecs=mp4a.40.2')).toBe('m4a');
    expect(extensionFor('audio/mp4')).toBe('m4a');
    expect(extensionFor('audio/wav')).toBe('wav');
    expect(extensionFor('')).toBe('audio');
  });
});

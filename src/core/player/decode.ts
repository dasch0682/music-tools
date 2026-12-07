/**
 * Decoding a file to PCM, for the waveform and for edits. Uses the Web Audio
 * `decodeAudioData` of an `OfflineAudioContext`, so no user gesture is needed. Which formats a
 * browser decodes (e.g. the audio track of a video file) is not verified here: a file it
 * cannot decode still plays when the media element can play it, without a waveform.
 */

export interface Decoded {
  sampleRate: number;
  /** Seconds. */
  duration: number;
  /** One array per channel. */
  channels: Float32Array[];
}

export type Decoder = (blob: Blob) => Promise<Decoded>;

/** Sample rate the waveform decoder resamples to. */
export const DECODE_SAMPLE_RATE = 44_100;

interface DecodeEnv {
  OfflineAudioContext?: new (channels: number, length: number, rate: number) => BaseAudioContext;
}

/** Browser decoder, or undefined where Web Audio is missing. */
export function browserDecoder(
  env: DecodeEnv = globalThis as unknown as DecodeEnv,
): Decoder | undefined {
  const Offline = env.OfflineAudioContext;
  if (!Offline) return undefined;
  return async (blob) => {
    const ctx = new Offline(1, 1, DECODE_SAMPLE_RATE);
    const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
    const channels: Float32Array[] = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
    return { sampleRate: buffer.sampleRate, duration: buffer.duration, channels };
  };
}

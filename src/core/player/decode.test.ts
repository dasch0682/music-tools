import { describe, expect, it } from 'vitest';
import { DECODE_SAMPLE_RATE, browserDecoder } from './decode';

describe('browserDecoder', () => {
  it('is missing without Web Audio', () => {
    expect(browserDecoder({})).toBeUndefined();
  });
  it('decodes with an OfflineAudioContext and returns every channel', async () => {
    const made: number[][] = [];
    const left = new Float32Array([0.1]);
    const right = new Float32Array([0.2]);
    class FakeOffline {
      constructor(...args: number[]) {
        made.push(args);
      }
      decodeAudioData = async () => ({
        sampleRate: DECODE_SAMPLE_RATE,
        duration: 2,
        numberOfChannels: 2,
        getChannelData: (c: number) => (c === 0 ? left : right),
      });
    }
    const decode = browserDecoder({
      OfflineAudioContext: FakeOffline as unknown as new () => BaseAudioContext,
    });
    const out = await decode?.(new Blob(['x']));
    expect(made).toEqual([[1, 1, DECODE_SAMPLE_RATE]]);
    expect(out).toEqual({ sampleRate: DECODE_SAMPLE_RATE, duration: 2, channels: [left, right] });
  });
});

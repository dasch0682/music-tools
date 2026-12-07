import { describe, expect, it, vi } from 'vitest';
import { startCapture } from './capture';
import { fakeCaptureEnv } from './fakeCapture.test-helpers';

const stream = {} as MediaStream;

describe('capture', () => {
  it('records in slices with the chosen format and bit rate, and measures the duration', async () => {
    const env = fakeCaptureEnv(['audio/webm;codecs=opus']);
    const progress = vi.fn();
    const c = startCapture(env, stream, { capBytes: 10_000_000, onProgress: progress });
    const r = env.last();
    expect(r.options).toEqual({ mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128_000 });
    expect(r.timeslice).toBe(1000);
    expect(c.format.codec).toBe('opus');
    r.emit(1000);
    r.emit(500);
    expect(progress).toHaveBeenLastCalledWith(1500);
    env.clock.now += 2500;
    expect(c.elapsedMs()).toBe(2500);
    const result = await c.stop();
    expect(result.blob.size).toBe(1500);
    expect(result.mimeType).toBe('audio/webm;codecs=opus');
    expect(result.durationSeconds).toBe(2.5);
    expect(result.autoStopped).toBe(false);
  });

  it('records AAC in MP4 when there is no Opus, and the browser default when nothing fits', () => {
    const aac = fakeCaptureEnv(['audio/mp4']);
    startCapture(aac, stream, { capBytes: 1e9 });
    expect(aac.last().options.mimeType).toBe('audio/mp4');
    const none = fakeCaptureEnv([]);
    startCapture(none, stream, { capBytes: 1e9 });
    expect(none.last().options).toEqual({ audioBitsPerSecond: 128_000 });
  });

  it('stops by itself before passing the cap, keeping what was recorded', async () => {
    const env = fakeCaptureEnv();
    const onAutoStop = vi.fn();
    const c = startCapture(env, stream, { capBytes: 100_000, onAutoStop });
    const r = env.last();
    r.emit(50_000);
    expect(r.state).toBe('recording');
    r.emit(20_000); // 70 000 + 2 × 16 000 > 100 000
    expect(r.state).toBe('inactive');
    expect(onAutoStop).toHaveBeenCalledTimes(1);
    const result = await c.stop();
    expect(result.autoStopped).toBe(true);
    expect(result.blob.size).toBe(70_000);
    expect(result.blob.size).toBeLessThanOrEqual(100_000);
  });

  it('an error ends the recording and keeps the data so far', async () => {
    const env = fakeCaptureEnv();
    const c = startCapture(env, stream, { capBytes: 1e9 });
    const r = env.last();
    r.emit(10);
    r.onerror?.(new Event('error'));
    const result = await c.stop();
    expect(result.blob.size).toBe(10);
  });
});

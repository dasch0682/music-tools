import { describe, expect, it } from 'vitest';
import { createListener, BLOCK_SIZE } from './listener';
import { fakeAudio, manualFrames } from './fakeAudio.test-helpers';
import { tone } from './signals.test-helpers';

describe('microphone listener', () => {
  it('opens the mic without voice processing and hands one block per frame', async () => {
    const audio = fakeAudio(() => tone(440));
    let processing: boolean | undefined;
    const request = audio.requestMic;
    audio.requestMic = (o) => {
      processing = o?.processing;
      return request(o);
    };
    const frames = manualFrames();
    const blocks: number[] = [];
    const l = createListener(audio, (s, rate) => blocks.push(s.length, rate), frames);
    expect(await l.start()).toBe('ok');
    expect(processing).toBe(false);
    expect(l.listening).toBe(true);
    frames.tick();
    frames.tick();
    expect(blocks).toEqual([BLOCK_SIZE, 48000, BLOCK_SIZE, 48000]);
    l.stop();
    expect(l.listening).toBe(false);
    expect(audio.micReleases).toBe(1);
    expect(frames.pending).toBe(0);
  });

  it('reports a refused microphone and does not listen', async () => {
    const l = createListener(fakeAudio(() => tone(440), 'denied'), () => undefined, manualFrames());
    expect(await l.start()).toBe('denied');
    expect(l.listening).toBe(false);
  });

  it('reports unavailable when there is no audio context', async () => {
    const audio = fakeAudio(() => tone(440));
    Object.defineProperty(audio, 'context', { value: null });
    const l = createListener(audio, () => undefined, manualFrames());
    expect(await l.start()).toBe('unavailable');
  });

  it('stop during start releases the mic it got', async () => {
    const audio = fakeAudio(() => tone(440));
    const l = createListener(audio, () => undefined, manualFrames());
    const p = l.start();
    l.stop();
    await p;
    expect(l.listening).toBe(false);
    expect(audio.micRequests).toBe(audio.micReleases);
  });
});

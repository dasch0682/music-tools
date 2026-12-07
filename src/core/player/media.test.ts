import { describe, expect, it, vi } from 'vitest';
import { applySpeed, createPlayerControl, keepsPitch, type PlayerMedia } from './media';
import type { LoopRange } from './loop';

function fakeMedia(extra: Record<string, unknown> = { preservesPitch: false }) {
  const media = {
    currentTime: 0,
    duration: 10,
    paused: true,
    playbackRate: 1,
    defaultPlaybackRate: 1,
    play: vi.fn(async () => {
      media.paused = false;
    }),
    pause: vi.fn(() => {
      media.paused = true;
    }),
    ...extra,
  };
  return media as typeof media & PlayerMedia;
}

describe('speed with pitch kept', () => {
  it('sets the rate and asks the browser to keep the pitch', () => {
    const m = fakeMedia();
    expect(applySpeed(m, 0.5)).toBe(0.5);
    expect(m.playbackRate).toBe(0.5);
    expect(m.defaultPlaybackRate).toBe(0.5);
    expect(m.preservesPitch).toBe(true);
    expect(keepsPitch(m)).toBe(true);
  });
  it('uses the prefixed names where only those exist', () => {
    const m = fakeMedia({ webkitPreservesPitch: false });
    applySpeed(m, 1.5);
    expect((m as unknown as { webkitPreservesPitch: boolean }).webkitPreservesPitch).toBe(true);
    expect('preservesPitch' in m).toBe(false);
    expect(keepsPitch(m)).toBe(true);
    expect(keepsPitch(fakeMedia({}))).toBe(false);
  });
  it('clamps the speed', () => {
    expect(applySpeed(fakeMedia(), 10)).toBe(2);
  });
});

describe('player control', () => {
  it('seeks inside the media', () => {
    const m = fakeMedia();
    const c = createPlayerControl(
      m,
      () => 10,
      () => undefined,
    );
    c.seek(4);
    expect(m.currentTime).toBe(4);
    c.seek(40);
    expect(m.currentTime).toBe(10);
  });
  it('plays from the start again at the end', async () => {
    const m = fakeMedia();
    m.currentTime = 10;
    await createPlayerControl(
      m,
      () => 10,
      () => undefined,
    ).play();
    expect(m.currentTime).toBe(0);
    expect(m.play).toHaveBeenCalled();
  });
  it('keeps the A–B loop: starts at A and jumps back at B', async () => {
    const m = fakeMedia();
    let loop: LoopRange | undefined = { a: 2, b: 4 };
    const c = createPlayerControl(
      m,
      () => 10,
      () => loop,
    );
    m.currentTime = 7;
    await c.play();
    expect(m.currentTime).toBe(2);
    m.currentTime = 3.5;
    expect(c.tick()).toBe(3.5);
    m.currentTime = 4.01;
    expect(c.tick()).toBe(2);
    loop = undefined;
    m.currentTime = 4.01;
    expect(c.tick()).toBe(4.01);
  });
});

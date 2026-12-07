import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createStubAudio } from '../../core/audio';
import { createStubStorage, type DataId, type StorageApi } from '../../core/storage';
import type { Decoder, PlayerSource } from '../../core/player';
import Player from './Player.svelte';

const t = createTranslate(() => 'en', allTables);

let app: ReturnType<typeof mount> | undefined;
let playSpy: ReturnType<typeof vi.spyOn>;

/** jsdom has no media playback: keep a fake clock per element. */
const times = new WeakMap<HTMLMediaElement, number>();
beforeEach(() => {
  let n = 0;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:fake-${++n}` }));
  URL.revokeObjectURL = vi.fn();
  playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('play'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('pause'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'get').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    return times.get(this) ?? 0;
  });
  vi.spyOn(HTMLMediaElement.prototype, 'currentTime', 'set').mockImplementation(function (
    this: HTMLMediaElement,
    v: number,
  ) {
    times.set(this, v);
  });
  Object.defineProperty(HTMLMediaElement.prototype, 'preservesPitch', {
    configurable: true,
    writable: true,
    value: false,
  });
});
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (HTMLMediaElement.prototype as { preservesPitch?: boolean }).preservesPitch;
});

/** 10 s of a ramp at 100 Hz sample rate. */
const decoder: Decoder = async () => ({
  sampleRate: 100,
  duration: 10,
  channels: [new Float32Array(1000).map((_, i) => (i % 100) / 100 - 0.5)],
});

interface RenderOpts {
  source: PlayerSource | undefined;
  storage?: StorageApi;
  decoder?: Decoder | undefined;
  onSaved?: (id: DataId) => void;
  audio?: ReturnType<typeof createStubAudio>;
}

async function render(opts: RenderOpts) {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(Player, {
    target,
    props: {
      t,
      source: opts.source,
      storage: opts.storage,
      decoder: 'decoder' in opts ? opts.decoder : decoder,
      ...(opts.onSaved ? { onSaved: opts.onSaved } : {}),
      ...(opts.audio ? { audio: opts.audio, owner: 'looper' } : {}),
    },
  });
  await settle();
  return target;
}

async function settle() {
  for (let i = 0; i < 5; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await tick();
  }
  flushSync();
}

const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const media = () => document.querySelector('audio') as HTMLAudioElement;
const click = async (id: string) => {
  q(id)?.click();
  await settle();
};

describe('Player: sources', () => {
  it('plays stored data by id (holds the id, the bytes stay in the store)', async () => {
    const storage = createStubStorage();
    const id = await storage.putData(new Blob(['take'], { type: 'audio/webm' }));
    const getData = vi.spyOn(storage, 'getData');
    await render({ source: { kind: 'data', id }, storage });
    expect(getData).toHaveBeenCalledWith(id);
    expect(media().getAttribute('src')).toMatch(/^blob:fake-/);
    expect(q('player-waveform')).not.toBeNull();
    expect(await storage.listData()).toHaveLength(1);
  });
  it('plays a picked file without storing it', async () => {
    const storage = createStubStorage();
    const file = new File(['vid'], 'lesson.mp4', { type: 'video/mp4' });
    await render({ source: { kind: 'file', file }, storage });
    expect(media().getAttribute('src')).toMatch(/^blob:fake-/);
    expect(q('player-time')?.textContent).toBe('0:00 / 0:10');
    expect(await storage.listData()).toEqual([]);
  });
  it('says so when the data is no longer stored', async () => {
    await render({ source: { kind: 'data', id: 'c1-3-gone' }, storage: createStubStorage() });
    expect(q('player-error')?.textContent).toBe(t('player.error.notFound'));
  });
  it('shows an empty state without a source', async () => {
    await render({ source: undefined });
    expect(q('player-empty')).not.toBeNull();
  });
});

describe('Player: waveform with seek', () => {
  const file = new File(['x'], 'a.wav', { type: 'audio/wav' });

  it('draws one bar per column and seeks where clicked', async () => {
    await render({ source: { kind: 'file', file } });
    const wave = q('player-waveform') as HTMLElement;
    expect(wave.querySelectorAll('rect.bar')).toHaveLength(200);
    wave.getBoundingClientRect = () =>
      ({ left: 100, width: 200, top: 0, height: 50, right: 300, bottom: 50 }) as DOMRect;
    wave.dispatchEvent(new PointerEvent('pointerdown', { clientX: 150, bubbles: true }));
    await settle();
    expect(media().currentTime).toBe(2.5);
    expect(q('player-time')?.textContent).toBe('0:02 / 0:10');
    expect(wave.querySelectorAll('rect.bar.played').length).toBe(50);
  });
  it('seeks with the keyboard', async () => {
    await render({ source: { kind: 'file', file } });
    const wave = q('player-waveform') as HTMLElement;
    wave.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await settle();
    expect(media().currentTime).toBe(10);
    wave.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    await settle();
    expect(media().currentTime).toBe(5);
    expect(wave.getAttribute('aria-valuenow')).toBe('5');
  });
  it('still plays and seeks without a waveform when the file cannot be decoded', async () => {
    await render({
      source: { kind: 'file', file },
      decoder: async () => Promise.reject(new Error('no')),
    });
    expect(q('player-waveform')?.querySelectorAll('rect.bar.flat')).toHaveLength(1);
    await click('player-play');
    expect(playSpy).toHaveBeenCalled();
  });
});

describe('Player: speed with pitch kept', () => {
  it('changes the rate and keeps the pitch', async () => {
    await render({ source: { kind: 'file', file: new File(['x'], 'a.wav') } });
    const input = q('player-speed') as HTMLInputElement;
    input.value = '0.5';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect(media().playbackRate).toBe(0.5);
    expect((media() as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch).toBe(true);
    expect(q('player-speed-value')?.textContent).toBe('50 %');
    expect(q('player-pitch-note')).toBeNull();
    await click('player-speed-reset');
    expect(media().playbackRate).toBe(1);
  });
  it('warns when the browser offers no pitch-kept speed change', async () => {
    delete (HTMLMediaElement.prototype as { preservesPitch?: boolean }).preservesPitch;
    await render({ source: { kind: 'file', file: new File(['x'], 'a.wav') } });
    expect(q('player-pitch-note')?.textContent).toBe(t('player.pitchUnknown'));
  });
});

describe('Player: A–B loop', () => {
  it('sets A and B, loops back to A when B is reached', async () => {
    await render({ source: { kind: 'file', file: new File(['x'], 'a.wav') } });
    expect((q('player-loop') as HTMLButtonElement).disabled).toBe(true);
    media().currentTime = 2;
    media().dispatchEvent(new Event('timeupdate'));
    await settle();
    await click('player-set-a');
    media().currentTime = 4;
    media().dispatchEvent(new Event('timeupdate'));
    await settle();
    await click('player-set-b');
    expect(q('player-loop-points')?.textContent?.trim()).toBe('A 0:02.0 · B 0:04.0');
    expect(q('player-loop-region')).not.toBeNull();
    await click('player-loop');
    expect(q('player-loop')?.getAttribute('aria-pressed')).toBe('true');
    // Turning the loop on outside it moves to A.
    expect(media().currentTime).toBe(2);
    await click('player-play');
    media().currentTime = 4.05;
    media().dispatchEvent(new Event('timeupdate'));
    await settle();
    expect(media().currentTime).toBe(2);
    await click('player-loop-clear');
    expect(q('player-loop-region')).toBeNull();
    media().currentTime = 4.05;
    media().dispatchEvent(new Event('timeupdate'));
    expect(media().currentTime).toBe(4.05);
  });
});

describe('Player: stop on leave', () => {
  it('pauses when the shell stops the owning tool', async () => {
    const audio = createStubAudio();
    await render({ source: { kind: 'file', file: new File(['x'], 'a.wav') }, audio });
    await click('player-play');
    expect(q('player-play')?.getAttribute('aria-pressed')).toBe('true');
    audio.stop('looper');
    await settle();
    expect(q('player-play')?.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('Player: data rules (D9)', () => {
  async function withLoop(storage: StorageApi, onSaved: (id: DataId) => void) {
    const id = await storage.finalId(
      await storage.putData(new Blob(['source'], { type: 'audio/webm' })),
    );
    await render({ source: { kind: 'data', id }, storage, onSaved });
    media().currentTime = 1;
    await click('player-set-a');
    media().currentTime = 3;
    media().dispatchEvent(new Event('timeupdate'));
    await settle();
    await click('player-set-b');
    return id;
  }

  it('saves the loop as NEW data and hands back only its id; the source is unchanged', async () => {
    const storage = createStubStorage();
    const saved: DataId[] = [];
    const srcId = await withLoop(storage, (id) => saved.push(id));
    await click('player-save-loop');
    expect(saved).toHaveLength(1);
    const newId = saved[0] as DataId;
    expect(await storage.finalId(newId)).not.toBe(srcId);
    expect(await (await storage.getData(srcId))?.blob.text()).toBe('source');
    expect((await storage.dataInfo(newId))?.mimeType).toBe('audio/wav');
    expect(q('player-saved')).not.toBeNull();
  });
  it('at the data space limit: refuses, writes nothing, offers the cleanup helper', async () => {
    const storage = createStubStorage();
    const saved: DataId[] = [];
    await withLoop(storage, (id) => saved.push(id));
    storage.setDataLimits({ maxDataBytes: 50 });
    await click('player-save-loop');
    expect(saved).toEqual([]);
    expect(q('space-blocked')).not.toBeNull();
    expect(await storage.listData()).toHaveLength(1);
  });
  it('over the per-file limit: refuses with a message', async () => {
    const storage = createStubStorage();
    await withLoop(storage, () => undefined);
    storage.setDataLimits({ maxFileBytes: 100 });
    await click('player-save-loop');
    expect(q('player-save-error')?.textContent).toBe(t('player.error.fileLimit'));
    expect(await storage.listData()).toHaveLength(1);
  });
});

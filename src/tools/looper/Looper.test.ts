import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import { createStubAudio } from '../../core/audio';
import { allTables, createTranslate } from '../../core/i18n';
import type { Decoder } from '../../core/player';
import { createSettingsEngine } from '../../core/settings';
import { MB, createStubStorage, isTempId, type StorageApi } from '../../core/storage';
import {
  createToolFeatures,
  createToolRegistry,
  featureSettingId,
  type ToolContext,
  type ToolHandoff,
} from '../../core/tools';
import { looperTool } from './index';
import { TRACKS_STORE, listTracks, type Track } from './tracks';
import TestLooperHost from './TestLooperHost.svelte';

let app: ReturnType<typeof mount> | undefined;
const times = new WeakMap<HTMLMediaElement, number>();

beforeEach(() => {
  let n = 0;
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => `blob:fake-${++n}` }));
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (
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
});
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** 10 s at 100 Hz sample rate. */
const decoder: Decoder = async () => ({
  sampleRate: 100,
  duration: 10,
  channels: [new Float32Array(1000).map((_, i) => (i % 100) / 100 - 0.5)],
});

interface RenderOpts {
  storage?: StorageApi | undefined;
  hidden?: string[];
  handoff?: boolean;
}

async function render(opts: RenderOpts = {}) {
  const settings = createSettingsEngineWithTools();
  const scope = { tool: 'looper' };
  for (const f of opts.hidden ?? []) {
    await settings.set(
      { ...must(settings.getDef(featureSettingId('looper', f))), default: true } as never,
      'tool',
      false as never,
      scope,
    );
  }
  const storage = 'storage' in opts ? opts.storage : createStubStorage();
  const audio = createStubAudio();
  const cleanup = vi.fn();
  let handoffHandler: ((h: ToolHandoff) => void) | undefined;
  const ctx: ToolContext = {
    toolId: 'looper',
    scope,
    mode: undefined,
    setMode: () => undefined,
    features: createToolFeatures(settings, looperTool, scope),
    onAction: () => () => undefined,
    t: createTranslate(() => 'en', allTables),
    language: 'en',
    settings,
    audio,
    storage,
    ...(opts.handoff
      ? {
          onHandoff: (h: (handoff: ToolHandoff) => void) => {
            handoffHandler = h;
            return () => (handoffHandler = undefined);
          },
        }
      : {}),
  };
  let clock = Date.UTC(2026, 11, 7, 10, 30);
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(TestLooperHost, {
    target,
    props: { ctx, onCleanup: cleanup, env: { decoder, now: () => clock++ } },
  });
  flushSync();
  await settle();
  return {
    storage,
    audio,
    cleanup,
    handoff: async (h: ToolHandoff) => {
      handoffHandler?.(h);
      await settle(16);
    },
  };
}

function createSettingsEngineWithTools() {
  const settings = createSettingsEngine();
  const registry = createToolRegistry();
  registry.register(looperTool);
  registerAppSettings(settings, registry);
  return settings;
}

async function settle(rounds = 8) {
  for (let i = 0; i < rounds; i++) {
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
  }
}

const must = <T,>(v: T | null | undefined): T => {
  if (v === null || v === undefined) throw new Error('missing');
  return v;
};
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const qa = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const text = (id: string) => q(id)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
async function click(id: string) {
  const el = q(id);
  if (!el) throw new Error(`missing ${id}`);
  el.click();
  await settle();
}

const audioFile = (name: string, bytes: number, type = 'audio/mpeg', fill = 1) =>
  new File([new Uint8Array(bytes).fill(fill)], name, { type });

/** Pick a file in the import input (as the browser's file chooser does). */
async function pick(file: File) {
  const input = q('looper-import-input') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new Event('change', { bubbles: true }));
  await settle(16);
}

async function at(seconds: number) {
  const media = must(document.querySelector('audio'));
  times.set(media, seconds);
  media.dispatchEvent(new Event('timeupdate'));
  await settle();
}

describe('Looper (T24)', () => {
  it('imports an audio file, lists it and plays it in the Player', async () => {
    await render();
    expect(text('looper-tracks-empty')).toMatch(/No tracks yet/);
    expect(text('looper-import-hint')).toBe(
      'The audio of a video file is used. Up to 5.0 MB per file.',
    );
    await pick(audioFile('Autumn_Leaves.mp3', 2000));
    expect(text('looper-notice')).toBe('Imported “Autumn Leaves”.');
    expect(qa('looper-track')).toHaveLength(1);
    expect(text('looper-track-name')).toBe('Autumn Leaves');
    expect(text('looper-track-date')).toMatch(/Dec 7, 2026/);
    expect(q('looper-track')?.getAttribute('aria-pressed')).toBe('true');
    expect(q('player')).not.toBeNull();
    await click('player-play');
    expect(q('player-play')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('imports a video file: its audio is played by the Player', async () => {
    const r = await render();
    await pick(audioFile('lesson.mp4', 3000, 'video/mp4'));
    const [track] = await listTracks(must(r.storage));
    expect(track).toMatchObject({ name: 'lesson', mimeType: 'video/mp4' });
    expect(document.querySelector('audio')?.getAttribute('src')).toMatch(/^blob:/);
    expect(q('player-play')).not.toBeNull();
  });

  it('refuses a file that is not audio or video', async () => {
    const r = await render();
    await pick(audioFile('score.pdf', 100, 'application/pdf'));
    expect(q('looper-notice')?.dataset.kind).toBe('unsupported');
    expect(await must(r.storage).listData()).toEqual([]);
  });

  it('simple track list: newest first, pick one to play, remove one', async () => {
    const r = await render();
    await pick(audioFile('one.mp3', 500, 'audio/mpeg', 1));
    await pick(audioFile('two.mp3', 500, 'audio/mpeg', 2));
    expect(qa('looper-track-name').map((e) => e.textContent)).toEqual(['two', 'one']);
    qa('looper-track')[1]?.click();
    await settle(16);
    expect(text('looper-current')).toBe('one');
    expect(qa('looper-track')[1]?.getAttribute('aria-pressed')).toBe('true');
    await click('looper-delete');
    await click('looper-delete-yes');
    expect(text('looper-notice')).toMatch(/audio is kept/);
    expect(qa('looper-track-name').map((e) => e.textContent)).toEqual(['two']);
    expect(q('player')).toBeNull();
    // The removed track's audio stays, unused.
    const data = await must(r.storage).listData();
    expect(data.map((d) => d.used).sort()).toEqual([false, true]);
  });

  it('A–B loop: playback that reaches B jumps back to A', async () => {
    await render();
    await pick(audioFile('song.mp3', 1000));
    await at(2);
    await click('player-set-a');
    await at(4);
    await click('player-set-b');
    await click('player-loop');
    expect(q('player-loop')?.getAttribute('aria-pressed')).toBe('true');
    expect(text('player-loop-points')).toMatch(/0:02\.0.*0:04\.0/);
    await click('player-play');
    await at(4.1);
    const media = must(document.querySelector('audio'));
    expect(media.currentTime).toBe(2);
  });

  it('slows down with the pitch kept; the speed stays when another track is picked', async () => {
    await render();
    await pick(audioFile('one.mp3', 500, 'audio/mpeg', 1));
    await pick(audioFile('two.mp3', 500, 'audio/mpeg', 2));
    const speed = q('player-speed') as HTMLInputElement;
    speed.value = '0.5';
    speed.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(text('player-speed-value')).toBe('50 %');
    const media = document.querySelector('audio') as HTMLAudioElement & {
      preservesPitch?: boolean;
    };
    expect(media.playbackRate).toBe(0.5);
    if ('preservesPitch' in media) expect(media.preservesPitch).toBe(true);
    qa('looper-track')[1]?.click();
    await settle(16);
    expect(text('player-speed-value')).toBe('50 %');
    expect((document.querySelector('audio') as HTMLAudioElement).playbackRate).toBe(0.5);
  });

  it('data rules: the track holds a pointer; the same file twice is stored once', async () => {
    const r = await render();
    const storage = must(r.storage);
    await pick(audioFile('song.mp3', 1200));
    await pick(audioFile('song again.mp3', 1200));
    expect(q('looper-notice')?.dataset.kind).toBe('existing');
    expect(text('looper-notice')).toBe('“song” is already in the list.');
    expect(qa('looper-track')).toHaveLength(1);
    await storage.whenSettled();
    expect(await storage.listData()).toHaveLength(1);
    const [track] = await listTracks(storage);
    const stored = await storage.get<Track>(TRACKS_STORE, must(track).id);
    expect(Object.values(must(stored)).some((v) => v instanceof Blob)).toBe(false);
    expect(isTempId(must(stored).dataRefs.audio)).toBe(false);
  });

  it('data rules: saving the A–B loop is a new track with new data; the original stays', async () => {
    const r = await render();
    const storage = must(r.storage);
    await pick(audioFile('song.mp3', 5000));
    const [original] = await listTracks(storage);
    await at(2);
    await click('player-set-a');
    await at(4);
    await click('player-set-b');
    await click('player-save-loop');
    await settle(24);
    const tracks = await listTracks(storage);
    expect(tracks).toHaveLength(2);
    const loop = must(tracks.find((x) => x.id !== must(original).id));
    expect(loop).toMatchObject({ name: 'song (loop)', fromTrackId: must(original).id });
    expect(loop.dataRefs.audio).not.toBe(must(original).dataRefs.audio);
    expect((await storage.getData(must(original).dataRefs.audio))?.blob.size).toBe(5000);
    expect(text('looper-current')).toBe('song (loop)');
  });

  it('refuses a file over the per-file limit with a notice; nothing is stored', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxFileBytes: MB, maxDataBytes: 10 * MB });
    await render({ storage });
    await pick(audioFile('long.wav', MB + 1, 'audio/wav'));
    expect(q('looper-notice')?.dataset.kind).toBe('fileLimit');
    expect(text('looper-notice')).toBe(
      'This file is larger than the maximum size per file (1.0 MB), so it was not imported.',
    );
    expect(await storage.listData()).toEqual([]);
    expect(await listTracks(storage)).toEqual([]);
  });

  it('at the data space limit an import is refused and the cleanup helper is offered', async () => {
    const storage = createStubStorage();
    await storage.putData(new Blob([new Uint8Array(1000)]));
    storage.setDataLimits({ maxDataBytes: 1200 });
    const r = await render({ storage });
    await pick(audioFile('song.mp3', 500));
    expect(q('space-blocked')).not.toBeNull();
    await click('space-blocked-open');
    expect(r.cleanup).toHaveBeenCalledTimes(1);
    // Nothing was deleted, nothing added.
    expect(await storage.listData()).toHaveLength(1);
    expect(await listTracks(storage)).toEqual([]);
  });

  it('"Open in looper" from a recorder take: a track points to the same data', async () => {
    const storage = createStubStorage();
    const id = await storage.putData(new Blob([new Uint8Array(700)], { type: 'audio/webm' }), {
      mimeType: 'audio/webm',
    });
    const r = await render({ storage, handoff: true });
    await r.handoff({ kind: 'data', id, name: 'Take 1', mimeType: 'audio/webm' });
    expect(text('looper-notice')).toBe('“Take 1” is ready to practise along with.');
    expect(text('looper-current')).toBe('Take 1');
    const [track] = await listTracks(storage);
    expect(must(track).dataRefs.audio).toBe(await storage.finalId(id));
    expect(await storage.listData()).toHaveLength(1);
    // Opened again: the same track, no copy.
    await r.handoff({ kind: 'data', id, name: 'Take 1' });
    expect(await listTracks(storage)).toHaveLength(1);
    expect(q('looper-notice')?.dataset.kind).toBe('existing');
  });

  it('without storage a picked file plays but is not kept', async () => {
    await render({ storage: undefined });
    expect(text('looper-import-hint')).toMatch(/not kept/);
    await pick(audioFile('song.mp3', 500));
    expect(q('looper-tracks')).toBeNull();
    expect(q('player-play')).not.toBeNull();
    expect(q('player-save-loop')).toBeNull();
  });

  it('a hidden track list is not shown', async () => {
    await render({ hidden: ['tracks'] });
    await pick(audioFile('song.mp3', 500));
    expect(q('looper-tracks')).toBeNull();
    expect(q('looper-tracks-empty')).toBeNull();
    expect(q('player-play')).not.toBeNull();
  });
});

describe('Looper message actions (T44)', () => {
  const info = (id: string) => {
    const el = q(id);
    return { name: el?.dataset.messageAction, href: el?.getAttribute('href'), tag: el?.tagName };
  };
  const cleanup = { name: 'cleanup', href: null, tag: 'BUTTON' };

  it('looper.notice.fileLimit links to the per-file limit', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxFileBytes: MB, maxDataBytes: 10 * MB });
    await render({ storage });
    await pick(audioFile('long.wav', MB + 1, 'audio/wav'));
    expect(q('looper-notice')?.dataset.kind).toBe('fileLimit');
    expect(info('looper-notice-action')).toEqual({
      name: 'fileLimit',
      href: '#/settings/storage/core.storage.maxFileMb',
      tag: 'A',
    });
  });

  it('looper.track.confirmDelete and looper.notice.deleted offer the cleanup helper', async () => {
    const r = await render();
    await pick(audioFile('one.mp3', 500));
    await click('looper-delete');
    expect(info('looper-delete-cleanup')).toEqual(cleanup);
    await click('looper-delete-cleanup');
    expect(r.cleanup).toHaveBeenCalledTimes(1);
    await click('looper-delete-yes');
    expect(q('looper-notice')?.dataset.kind).toBe('deleted');
    expect(info('looper-notice-action')).toEqual(cleanup);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { registerAppSettings } from '../../appSettings';
import { createStubAudio, type AudioCoreApi } from '../../core/audio';
import { allTables, createTranslate } from '../../core/i18n';
import type { Decoder } from '../../core/player';
import { createSettingsEngine } from '../../core/settings';
import {
  MB,
  createStubStorage,
  isTempId,
  type StorageApi,
} from '../../core/storage';
import {
  createToolFeatures,
  createToolRegistry,
  featureSettingId,
  type ToolContext,
  type ToolHandoff,
} from '../../core/tools';
import { recorderTool } from './index';
import { TAKES_STORE, listTakes, type Take } from './takes';
import TestRecorderHost from './TestRecorderHost.svelte';
import { fakeCaptureEnv, type FakeCaptureEnv } from './fakeCapture.test-helpers';
import type { ShareEnv } from './share';

let app: ReturnType<typeof mount> | undefined;
const times = new WeakMap<HTMLMediaElement, number>();
let playSpy: ReturnType<typeof vi.spyOn>;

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

type MicAudio = AudioCoreApi & { released: number };

function micAudio(result: 'ok' | 'denied' = 'ok'): MicAudio {
  const audio = createStubAudio() as MicAudio;
  audio.released = 0;
  audio.requestMic = vi.fn(async () =>
    result === 'ok'
      ? { ok: true as const, stream: {} as MediaStream }
      : { ok: false as const, reason: 'denied' as const },
  );
  audio.releaseMic = () => void audio.released++;
  return audio;
}

interface RenderOpts {
  storage?: StorageApi | undefined;
  audio?: MicAudio;
  capture?: FakeCaptureEnv | null;
  share?: ShareEnv;
  canOpen?: (id: string) => boolean;
  openIn?: (id: string, h: ToolHandoff) => boolean;
  hidden?: string[];
}

async function render(opts: RenderOpts = {}) {
  const settings = createSettingsEngine();
  const registry = createToolRegistry();
  registry.register(recorderTool);
  registerAppSettings(settings, registry);
  const scope = { tool: 'recorder' };
  for (const f of opts.hidden ?? []) {
    await settings.set(
      { ...must(settings.getDef(featureSettingId('recorder', f))), default: true } as never,
      'tool',
      false as never,
      scope,
    );
  }
  let handler: ((id: string) => void) | undefined;
  const storage = 'storage' in opts ? opts.storage : createStubStorage();
  const audio = opts.audio ?? micAudio();
  const capture = opts.capture === undefined ? fakeCaptureEnv() : opts.capture;
  const share: ShareEnv = opts.share ?? { download: vi.fn() };
  const cleanup = vi.fn();
  const ctx: ToolContext = {
    toolId: 'recorder',
    scope,
    mode: undefined,
    setMode: () => undefined,
    features: createToolFeatures(settings, recorderTool, scope),
    onAction: (h) => {
      handler = h;
      return () => (handler = undefined);
    },
    t: createTranslate(() => 'en', allTables),
    language: 'en',
    settings,
    audio,
    storage,
    ...(opts.canOpen ? { canOpen: opts.canOpen } : {}),
    ...(opts.openIn ? { openIn: opts.openIn } : {}),
  };
  let clock = Date.UTC(2026, 11, 7, 10, 30);
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(TestRecorderHost, {
    target,
    props: {
      ctx,
      onCleanup: cleanup,
      env: { capture, share, decoder, now: () => clock++ },
    },
  });
  flushSync();
  await settle();
  return {
    storage,
    audio,
    capture,
    share,
    cleanup,
    action: async (id: string) => {
      handler?.(id);
      await settle();
    },
  };
}

function close() {
  if (app) unmount(app);
  app = undefined;
}

/** Let promises (storage, hashing) run and the DOM update. */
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
function type(id: string, value: string) {
  const el = q(id) as HTMLInputElement | HTMLTextAreaElement;
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

/** Record `slices` slices of `bytes` each, then stop with the button. */
async function record(env: FakeCaptureEnv, slices = [2000, 2000], stop = true) {
  await click('recorder-toggle');
  const r = env.last();
  for (const b of slices) r.emit(b);
  env.clock.now += 3000;
  flushSync();
  if (stop) await click('recorder-toggle');
  await settle(16);
}

describe('Recorder (T23)', () => {
  it('records from the microphone and plays the take back', async () => {
    const r = await render();
    const env = r.capture as FakeCaptureEnv;
    expect(text('recorder-takes-empty')).toBe('No takes yet.');
    await click('recorder-toggle');
    expect(r.audio.requestMic).toHaveBeenCalledWith({ processing: false });
    expect(text('recorder-status')).toMatch(/^Recording 0:0\d · 0\.0 MB$/);
    expect(q('recorder-toggle')?.getAttribute('aria-pressed')).toBe('true');
    env.last().emit(4000);
    env.clock.now += 3000;
    await click('recorder-toggle');
    await settle(16);
    expect(env.last().state).toBe('inactive');
    expect(r.audio.released).toBe(1);
    expect(text('recorder-notice')).toBe('Saved as “Take 1”.');
    expect(qa('recorder-take')).toHaveLength(1);
    expect(text('recorder-take-name')).toBe('Take 1');
    expect(text('recorder-take-duration')).toBe('0:03');
    // The new take is selected: the Player plays it.
    expect(q('player')).not.toBeNull();
    await settle(16);
    await click('player-play');
    expect(playSpy).toHaveBeenCalled();
    expect(q('player-play')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('the hands-free toggle starts and stops recording; leaving the tab saves the take', async () => {
    const r = await render();
    const env = r.capture as FakeCaptureEnv;
    await r.action('toggle');
    expect(env.last().state).toBe('recording');
    env.last().emit(100);
    await r.action('toggle');
    await settle(16);
    expect(qa('recorder-take')).toHaveLength(1);
    await r.action('toggle');
    env.last().emit(200);
    r.audio.stop('recorder');
    await settle(16);
    expect(qa('recorder-take')).toHaveLength(2);
    expect(qa('recorder-take-name').map((e) => e.textContent)).toContain('Take 2');
  });

  it('lists saved takes with name, date and note; name and note can be edited', async () => {
    const r = await render();
    await record(r.capture as FakeCaptureEnv);
    expect(text('recorder-take-date')).toMatch(/Dec 7, 2026/);
    type('recorder-edit-name', 'Scales in B♭');
    type('recorder-edit-note', 'Too fast at bar 12');
    await click('recorder-edit-save');
    expect(text('recorder-edit-saved')).toBe('Saved.');
    expect(text('recorder-take-name')).toBe('Scales in B♭');
    expect(text('recorder-take-note')).toBe('Too fast at bar 12');
    const [stored] = await listTakes(must(r.storage));
    expect(stored).toMatchObject({ name: 'Scales in B♭', note: 'Too fast at bar 12' });
  });

  it('has a playback speed control (pitch kept) that stays when another take is picked', async () => {
    const r = await render();
    const env = r.capture as FakeCaptureEnv;
    await record(env, [1000]);
    await record(env, [1500]);
    const speed = q('player-speed') as HTMLInputElement;
    speed.value = '0.75';
    speed.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    expect(text('player-speed-value')).toBe('75 %');
    const media = document.querySelector('audio') as HTMLAudioElement;
    expect(media.playbackRate).toBe(0.75);
    qa('recorder-take')[1]?.click();
    await settle(16);
    expect(text('player-speed-value')).toBe('75 %');
  });

  it('exports the take as an audio file (download, and share where the browser can)', async () => {
    const share: ShareEnv = {
      canShare: () => true,
      share: vi.fn(async () => undefined),
      download: vi.fn(),
    };
    const r = await render({ share });
    await record(r.capture as FakeCaptureEnv, [3000]);
    await click('recorder-download');
    const file = vi.mocked(share.download).mock.calls[0]?.[0];
    expect(file?.name).toBe('Take 1.webm');
    expect(file?.type).toBe('audio/webm;codecs=opus');
    expect(file?.size).toBe(3000);
    await click('recorder-share');
    expect(share.share).toHaveBeenCalledWith({ files: [expect.any(File)], title: 'Take 1' });
  });

  it('shows no Share button where the browser cannot share files', async () => {
    const r = await render();
    await record(r.capture as FakeCaptureEnv);
    expect(q('recorder-download')).not.toBeNull();
    expect(q('recorder-share')).toBeNull();
  });

  it('shows the storage meter: used, unused and free before the limit, and the per-file limit', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxDataBytes: 10 * MB, maxFileBytes: 5 * MB });
    const r = await render({ storage });
    await record(r.capture as FakeCaptureEnv, [MB / 2]);
    expect(q('recorder-meter')).not.toBeNull();
    expect(text('legend-used')).toBe('Used: 0.5 MB');
    expect(text('legend-unused')).toBe('Unused: 0.0 MB');
    expect(text('legend-free')).toBe('Free before the limit: 9.5 MB');
    expect(text('recorder-meter-file')).toBe(
      'Up to 5.0 MB per recording (about 5 min at 128 kbps).',
    );
    expect(text('recorder-format')).toBe('Format: audio/webm;codecs=opus');
  });

  it('at the data space limit recording is blocked and the cleanup helper is offered', async () => {
    const storage = createStubStorage();
    await storage.putData(new Blob([new Uint8Array(1000)]));
    storage.setDataLimits({ maxDataBytes: 1000 });
    const r = await render({ storage });
    expect(text('recorder-blocked')).toMatch(/recording is blocked/);
    await click('recorder-toggle');
    expect(r.audio.requestMic).not.toHaveBeenCalled();
    expect((r.capture as FakeCaptureEnv).recorders).toHaveLength(0);
    await click('recorder-cleanup');
    expect(r.cleanup).toHaveBeenCalledTimes(1);
    // Nothing was deleted.
    expect(await storage.listData()).toHaveLength(1);
    // After room was made (here: a higher limit), recording works again.
    storage.setDataLimits({ maxDataBytes: 10 * MB });
    await click('recorder-toggle');
    expect(text('recorder-status')).toMatch(/^Recording/);
    expect(q('recorder-blocked')).toBeNull();
  });

  it('stops by itself at the per-file limit, saves the take and says so', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxFileBytes: 100_000, maxDataBytes: 10 * MB });
    const r = await render({ storage });
    const env = r.capture as FakeCaptureEnv;
    await record(env, [40_000, 40_000], false);
    expect(env.last().state).toBe('inactive');
    expect(q('recorder-notice')?.dataset.kind).toBe('autoStopFile');
    expect(text('recorder-notice')).toMatch(/maximum size per file \(0\.1 MB\)/);
    const takes = await listTakes(storage);
    expect(takes).toHaveLength(1);
    expect((await storage.dataInfo(must(takes[0]).dataRefs.audio))?.size).toBe(80_000);
  });

  it('a recording the store still refuses is kept in memory for download, nothing stored', async () => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxFileBytes: 100_000, maxDataBytes: 10 * MB });
    const share: ShareEnv = { download: vi.fn() };
    const r = await render({ storage, share });
    // One slice larger than the limit (an encoder far above its bit rate).
    await record(r.capture as FakeCaptureEnv, [150_000], false);
    expect(q('recorder-notice')?.dataset.kind).toBe('fileLimit');
    expect(await storage.listData()).toEqual([]);
    expect(await listTakes(storage)).toEqual([]);
    await click('recorder-unsaved-download');
    expect(vi.mocked(share.download).mock.calls[0]?.[0].size).toBe(150_000);
  });

  it('opens a take in the looper by pointer, when the looper exists', async () => {
    const openIn = vi.fn(() => true);
    const r = await render({ canOpen: (id) => id === 'looper', openIn });
    await record(r.capture as FakeCaptureEnv);
    const [take] = await listTakes(must(r.storage));
    await click('recorder-open-looper');
    expect(openIn).toHaveBeenCalledWith('looper', {
      kind: 'data',
      id: must(take).dataRefs.audio,
      name: 'Take 1',
      mimeType: 'audio/webm;codecs=opus',
    });
  });

  it('has no "Open in looper" button without a looper', async () => {
    const r = await render({ canOpen: () => false });
    await record(r.capture as FakeCaptureEnv);
    expect(q('recorder-open-looper')).toBeNull();
  });

  it('data rules: takes hold pointers; a clip is a new take with new data; removing keeps the audio', async () => {
    const r = await render();
    const storage = must(r.storage);
    await record(r.capture as FakeCaptureEnv, [5000]);
    const [original] = await listTakes(storage);
    const stored = await storage.get<Take>(TAKES_STORE, must(original).id);
    expect(Object.values(must(stored)).some((v) => v instanceof Blob)).toBe(false);
    expect(isTempId(must(stored).dataRefs.audio)).toBe(false);
    // Player edit: A–B clip saved as new data, pointed to by a NEW take.
    const media = must(document.querySelector('audio'));
    const at = async (seconds: number) => {
      times.set(media, seconds);
      media.dispatchEvent(new Event('timeupdate'));
      await settle();
    };
    await at(2);
    await click('player-set-a');
    await at(4);
    await click('player-set-b');
    await click('player-save-loop');
    await settle(24);
    const takes = await listTakes(storage);
    expect(takes).toHaveLength(2);
    const clip = must(takes.find((x) => x.id !== must(original).id));
    expect(clip).toMatchObject({ name: 'Take 1 (clip)', fromTakeId: must(original).id });
    expect(clip.dataRefs.audio).not.toBe(must(original).dataRefs.audio);
    expect((await storage.getData(must(original).dataRefs.audio))?.blob.size).toBe(5000);
    // Remove the clip take: its audio stays, unused.
    await click('recorder-delete');
    await click('recorder-delete-yes');
    expect(text('recorder-notice')).toMatch(/audio is kept/);
    expect(await listTakes(storage)).toHaveLength(1);
    const info = await storage.dataInfo(clip.dataRefs.audio);
    expect(info?.used).toBe(false);
  });

  it('hidden features are not shown', async () => {
    const r = await render({ hidden: ['takes', 'export', 'meter'] });
    await record(r.capture as FakeCaptureEnv);
    expect(q('recorder-takes')).toBeNull();
    expect(q('recorder-download')).toBeNull();
    expect(q('recorder-meter')).toBeNull();
  });

  it('says why it cannot record: no MediaRecorder, no storage, microphone refused', async () => {
    await render({ capture: null });
    await click('recorder-toggle');
    expect(text('recorder-status')).toBe('Recording is not available in this browser.');
    close();
    await render({ storage: undefined });
    expect(text('recorder-status')).toMatch(/cannot be saved here/);
    expect((q('recorder-toggle') as HTMLButtonElement).disabled).toBe(true);
    close();
    await render({ audio: micAudio('denied') });
    await click('recorder-toggle');
    expect(text('recorder-status')).toMatch(/Microphone access was refused/);
  });
});

describe('Recorder message actions (T44)', () => {
  const action = (id: string) => {
    const el = q(id);
    return { name: el?.dataset.messageAction, href: el?.getAttribute('href'), tag: el?.tagName };
  };
  const dataLimit = { name: 'dataLimit', href: '#/settings/storage/core.storage.maxDataMb', tag: 'A' };
  const fileLimit = { name: 'fileLimit', href: '#/settings/storage/core.storage.maxFileMb', tag: 'A' };
  const cleanup = { name: 'cleanup', href: null, tag: 'BUTTON' };

  const limited = (maxFileBytes: number, maxDataBytes: number) => {
    const storage = createStubStorage();
    storage.setDataLimits({ maxFileBytes, maxDataBytes });
    return storage;
  };

  const cases: {
    key: string;
    kind: string;
    run: () => Promise<void>;
    host: string;
    expected: typeof dataLimit | typeof cleanup;
  }[] = [
    {
      key: 'recorder.notice.autoStopSpace',
      kind: 'autoStopSpace',
      host: 'recorder-notice-action',
      expected: dataLimit,
      run: async () => {
        const r = await render({ storage: limited(5 * MB, 100_000) });
        await record(r.capture as FakeCaptureEnv, [40_000, 40_000], false);
      },
    },
    {
      key: 'recorder.notice.autoStopFile',
      kind: 'autoStopFile',
      host: 'recorder-notice-action',
      expected: fileLimit,
      run: async () => {
        const r = await render({ storage: limited(100_000, 10 * MB) });
        await record(r.capture as FakeCaptureEnv, [40_000, 40_000], false);
      },
    },
    {
      key: 'recorder.notice.fileLimit',
      kind: 'fileLimit',
      host: 'recorder-notice-action',
      expected: fileLimit,
      run: async () => {
        const r = await render({ storage: limited(100_000, 10 * MB) });
        await record(r.capture as FakeCaptureEnv, [150_000], false);
      },
    },
    {
      key: 'recorder.notice.spaceLimit',
      kind: 'spaceLimit',
      host: 'recorder-notice-action',
      expected: cleanup,
      run: async () => {
        const storage = limited(5 * MB, 100_000);
        const r = await render({ storage });
        const env = r.capture as FakeCaptureEnv;
        await click('recorder-toggle');
        await storage.putData(new Blob([new Uint8Array(90_000)]));
        env.last().emit(20_000);
        await click('recorder-toggle');
        await settle(16);
      },
    },
    {
      key: 'recorder.notice.deleted',
      kind: 'deleted',
      host: 'recorder-notice-action',
      expected: cleanup,
      run: async () => {
        const r = await render();
        await record(r.capture as FakeCaptureEnv, [5000]);
        await click('recorder-delete');
        await click('recorder-delete-yes');
      },
    },
  ];

  it.each(cases)('$key shows an action to $expected.name', async ({ kind, run, host, expected }) => {
    await run();
    expect(q('recorder-notice')?.dataset.kind).toBe(kind);
    expect(action(host)).toEqual(expected);
  });

  it('recorder.blocked offers the limit and the cleanup helper', async () => {
    const storage = createStubStorage();
    await storage.putData(new Blob([new Uint8Array(1000)]));
    storage.setDataLimits({ maxDataBytes: 1000 });
    await render({ storage });
    expect(action('recorder-blocked-limit')).toEqual(dataLimit);
    expect(action('recorder-cleanup')).toEqual(cleanup);
  });

  it('recorder.take.confirmDelete offers the cleanup helper (one tap)', async () => {
    const r = await render();
    await record(r.capture as FakeCaptureEnv, [5000]);
    await click('recorder-delete');
    expect(action('recorder-delete-cleanup')).toEqual(cleanup);
    await click('recorder-delete-cleanup');
    expect(r.cleanup).toHaveBeenCalledTimes(1);
  });

  it('microphone refused: a help sentence and no settings action', async () => {
    await render({ audio: micAudio('denied') });
    await click('recorder-toggle');
    expect(text('recorder-status')).toBe(
      'Microphone access was refused. Allow it in the browser to record.',
    );
    expect(document.querySelector('[data-message-action]')).toBeNull();
  });
});

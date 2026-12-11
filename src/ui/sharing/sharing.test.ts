import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { allTables, createTranslate } from '../../core/i18n';
import { createPresets, toolMode } from '../../core/presets';
import { createSettingsEngine, type SettingDef } from '../../core/settings';
import { buildPayload, makeLink, payloadToFileText } from '../../core/sharing';
import { SETTINGS_SCHEMA_VERSION } from '../../core/schema';
import PresetManager from '../presets/PresetManager.svelte';
import { defaultPreset } from '../shell/settings';
import ImportDialog from './ImportDialog.svelte';
import ShareDialog from './ShareDialog.svelte';

let app: ReturnType<typeof mount> | undefined;
afterEach(() => {
  if (app) unmount(app);
  app = undefined;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const bpm: SettingDef<number> = {
  id: 'metronome.bpm',
  type: 'number',
  default: 100,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'metronome.bpm',
};
const tools = [
  { id: 'tuner', nameKey: 'tuner.name' },
  { id: 'metronome', nameKey: 'metronome.name' },
];
const t = createTranslate(() => 'en', allTables);
const tick = () => new Promise((r) => setTimeout(r, 20));
const q = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
async function click(el: HTMLElement | null) {
  el?.click();
  flushSync();
  await tick();
  flushSync();
}
function type(el: HTMLElement | null, value: string) {
  const input = el as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}
function env() {
  const settings = createSettingsEngine();
  settings.register(bpm);
  settings.register(toolMode);
  settings.register(defaultPreset);
  let n = 0;
  const presets = createPresets({ settings, newId: () => `p${++n}` });
  return { settings, presets };
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mountIn = (c: any, props: Record<string, unknown>) => {
  const target = document.createElement('div');
  document.body.append(target);
  app = mount(c, { target, props });
  flushSync();
};

describe('ShareDialog', () => {
  it('shows a link with the payload in the fragment, and copies it', async () => {
    const { settings } = env();
    await settings.set(bpm, 'tool', 150, { tool: 'metronome' });
    const payload = buildPayload(settings, {
      name: 'Mine',
      toolIds: ['metronome'],
      source: { kind: 'all' },
    });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    mountIn(ShareDialog, {
      payload,
      t,
      onClose: () => undefined,
      baseUrl: 'https://x.test/mustrain/',
    });
    await tick();
    flushSync();
    const link = (q('share-link') as HTMLInputElement).value;
    expect(link).toMatch(/^https:\/\/x\.test\/mustrain\/#share=1\./);
    await click(q('share-copy'));
    expect(writeText).toHaveBeenCalledWith(link);
    expect(q('share-note')?.textContent).toBe('Link copied.');
  });

  it('falls back to the file when the link is too long', async () => {
    const payload = {
      app: 'mustrain' as const,
      v: 1,
      name: 'Big',
      tools: ['tuner'],
      entries: Array.from({ length: 300 }, (_, i) => ({
        id: 'tuner.x',
        level: 'tool' as const,
        tool: 'tuner',
        value: `v${(i * 104729) % 99991}-${(i * 7919) % 10007}`,
      })),
    };
    expect((await makeLink(payload, 'https://x.test/')).fits).toBe(false);
    mountIn(ShareDialog, { payload, t, onClose: () => undefined, baseUrl: 'https://x.test/' });
    await tick();
    flushSync();
    expect(q('share-link')).toBeNull();
    expect(q('share-too-long')).not.toBeNull();
    expect(q('share-file')).not.toBeNull();
  });
});

describe('ImportDialog', () => {
  it('previews a link, then imports only after confirm', async () => {
    const a = env();
    await a.settings.set(bpm, 'tool', 150, { tool: 'metronome' });
    const { link } = await makeLink(
      buildPayload(a.settings, {
        name: 'Shared',
        toolIds: ['metronome', 'tuner'],
        source: { kind: 'all' },
      }),
      'https://x.test/mustrain/',
    );
    const b = env();
    mountIn(ImportDialog, {
      presets: b.presets,
      settings: b.settings,
      tools,
      t,
      initialText: link,
      onClose: () => undefined,
    });
    await tick();
    flushSync();
    expect((q('import-name') as HTMLInputElement).value).toBe('Shared');
    expect(q('import-values')?.textContent).toContain('1 value will');
    expect(b.presets.list()).toHaveLength(0);
    await click(q('import-confirm'));
    expect(b.presets.list().map((p) => p.name)).toEqual(['Shared']);
    expect(b.settings.get(bpm, { preset: 'p1', tool: 'metronome' })).toBe(150);
    expect(q('import-done')).not.toBeNull();
  });

  it('cancel imports nothing; a bad link shows an error', async () => {
    const b = env();
    let closed = false;
    mountIn(ImportDialog, {
      presets: b.presets,
      settings: b.settings,
      tools,
      t,
      onClose: () => (closed = true),
    });
    type(q('import-text'), 'nonsense');
    await click(q('import-preview'));
    expect(q('import-error')?.textContent).toMatch(/not a Music Training/);
    await click(q('import-cancel'));
    expect(closed).toBe(true);
    expect(b.presets.list()).toHaveLength(0);
  });

  it('imports from a file', async () => {
    const a = env();
    await a.settings.set(bpm, 'tool', 77, { tool: 'metronome' });
    const text = payloadToFileText(
      buildPayload(a.settings, {
        name: 'FromFile',
        toolIds: ['metronome'],
        source: { kind: 'all' },
      }),
    );
    const b = env();
    mountIn(ImportDialog, {
      presets: b.presets,
      settings: b.settings,
      tools,
      t,
      onClose: () => undefined,
    });
    const input = q('import-file') as HTMLInputElement;
    const file = new File([text], 'x.mustrain.json', { type: 'application/json' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    flushSync();
    expect((q('import-name') as HTMLInputElement).value).toBe('FromFile');
    await click(q('import-confirm'));
    expect(b.settings.get(bpm, { preset: 'p1', tool: 'metronome' })).toBe(77);
  });
});

describe('PresetManager sharing', () => {
  it('shares a saved preset and opens the import dialog', async () => {
    const { settings, presets } = env();
    await presets.saveAs({ name: 'Guitar', toolIds: ['metronome'], source: { kind: 'all' } });
    mountIn(PresetManager, {
      api: presets,
      settings,
      tools,
      source: { kind: 'all' },
      currentToolIds: ['tuner', 'metronome'],
      t,
      onClose: () => undefined,
    });
    await click(q('preset-share-p1'));
    expect(q('share-dialog')).not.toBeNull();
    await click(q('share-close'));
    expect(q('share-dialog')).toBeNull();
    await click(q('import-open'));
    expect(q('import-dialog')).not.toBeNull();
  });
});

describe('ImportDialog: settings schema version (T27)', () => {
  const raw = (extra: Record<string, unknown> = {}) =>
    JSON.stringify({
      app: 'mustrain',
      v: 1,
      name: 'Old',
      tools: ['metronome'],
      entries: [{ id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 120 }],
      ...extra,
    });

  it('shows "Upgraded from vX to vY" for a link made before versioning', async () => {
    const { settings, presets } = env();
    mountIn(ImportDialog, {
      presets,
      settings,
      tools,
      t,
      initialText: raw(),
      onClose: () => undefined,
    });
    await tick();
    flushSync();
    expect(q('import-upgraded')?.textContent).toBe(
      `Upgraded from v0 to v${SETTINGS_SCHEMA_VERSION}.`,
    );
    expect(q('import-newer-warning')).toBeNull();
  });

  it('refuses a newer link, then loads it on "Load anyway, at my own risk" with a warning', async () => {
    const { settings, presets } = env();
    mountIn(ImportDialog, {
      presets,
      settings,
      tools,
      t,
      initialText: raw({ schemaVersion: SETTINGS_SCHEMA_VERSION + 1 }),
      onClose: () => undefined,
    });
    await tick();
    flushSync();
    expect(q('import-error')?.textContent).toMatch(/newer version of the app/);
    expect(q('import-preview-box')).toBeNull();
    expect(q('import-load-anyway')?.textContent).toBe('Load anyway, at my own risk');
    await click(q('import-load-anyway'));
    expect(q('import-newer-warning')).not.toBeNull();
    expect(q('import-load-anyway')).toBeNull();
    await click(q('import-confirm'));
    expect(presets.list()).toHaveLength(1);
  });

  it('takes a safety snapshot of the settings and presets before the import', async () => {
    const { settings, presets } = env();
    const snapshot = vi.fn().mockResolvedValue({});
    mountIn(ImportDialog, {
      presets,
      settings,
      tools,
      t,
      initialText: raw({ schemaVersion: SETTINGS_SCHEMA_VERSION }),
      history: { snapshot },
      onClose: () => undefined,
    });
    await tick();
    flushSync();
    expect(snapshot).not.toHaveBeenCalled();
    await click(q('import-confirm'));
    expect(snapshot).toHaveBeenCalledWith('import');
    expect(presets.list()).toHaveLength(1);
  });
});

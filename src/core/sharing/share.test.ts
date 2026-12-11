import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { createPresets, toolMode } from '../presets';
import { createSettingsEngine, type SettingDef } from '../settings';
import { SETTINGS_SCHEMA_VERSION } from '../schema';
import { decodePayload, encodePayload, extractShareText, FRAGMENT_KEY } from './codec';
import {
  MAX_LINK_LENGTH,
  applyShare,
  buildPayload,
  buildPresetPayload,
  makeLink,
  payloadToFileText,
  previewShare,
} from './share';
import { SHARE_APP, SHARE_VERSION, ShareError, type SharePayload } from './types';

const bpm: SettingDef<number> = {
  id: 'metronome.bpm',
  type: 'number',
  default: 100,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'metronome.bpm',
  min: 20,
  max: 300,
};
const a4: SettingDef<number> = {
  id: 'tuner.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'tuner.a4',
};
const theme: SettingDef<string> = {
  id: 'core.theme',
  type: 'string',
  default: 'auto',
  levels: ['app'],
  labelKey: 'core.theme',
};

function setup() {
  const settings = createSettingsEngine();
  settings.register(bpm);
  settings.register(a4);
  settings.register(theme);
  settings.register(toolMode);
  let n = 0;
  const presets = createPresets({ settings, newId: () => `p${++n}` });
  return { settings, presets };
}
const BASE = 'https://example.org/mustrain/';
const TOOLS = ['metronome', 'tuner', 'drone'];

describe('share codec', () => {
  it('round-trips a versioned payload through a compressed fragment text', async () => {
    const payload: SharePayload = {
      app: SHARE_APP,
      v: SHARE_VERSION,
      name: 'Gitarre ñ 🎸',
      tools: ['tuner'],
      entries: [{ id: 'tuner.a4', level: 'tool', tool: 'tuner', value: 442 }],
    };
    const text = await encodePayload(payload);
    expect(text).toMatch(/^1\.[zr]\.[A-Za-z0-9_-]+$/);
    expect(await decodePayload(text)).toEqual(payload);
  });

  it('puts the payload in the URL fragment only (nothing before the #)', async () => {
    const { settings } = setup();
    const payload = buildPayload(settings, {
      name: 'X',
      toolIds: ['tuner'],
      source: { kind: 'all' },
    });
    const { link } = await makeLink(payload, `${BASE}?a=1#old`);
    const [before, after] = link.split('#');
    expect(before).toBe(`${BASE}?a=1`);
    expect(after?.startsWith(`${FRAGMENT_KEY}=1.`)).toBe(true);
    expect(link.split('#')).toHaveLength(2);
  });

  it('finds the text in a full link, a fragment or bare text', async () => {
    const text = await encodePayload({ app: SHARE_APP, v: 1, name: 'a', tools: [], entries: [] });
    expect(extractShareText(`${BASE}#share=${text}`)).toBe(text);
    expect(extractShareText(`#share=${text}`)).toBe(text);
    expect(extractShareText(` ${text} `)).toBe(text);
    expect(extractShareText('hello')).toBeUndefined();
  });

  it('rejects damaged, newer and oversized data', async () => {
    await expect(decodePayload('1.z.@@@')).rejects.toMatchObject({ code: 'format' });
    await expect(decodePayload('1.z.AAAA')).rejects.toBeInstanceOf(ShareError);
    await expect(decodePayload('9.z.AAAA')).rejects.toMatchObject({ code: 'version' });
    const big = await encodePayload({
      app: SHARE_APP,
      v: 1,
      name: 'x'.repeat(400_000),
      tools: [],
      entries: [],
    });
    await expect(decodePayload(big)).rejects.toMatchObject({ code: 'size' });
  });
});

describe('share: build and import', () => {
  it('shares a preset with its modes and values, not app-level values', async () => {
    const { settings, presets } = setup();
    await settings.set(theme, 'app', 'dark');
    await settings.set(bpm, 'tool', 140, { tool: 'metronome' });
    await settings.set(toolMode, 'tool', 'play', { tool: 'tuner' });
    const p = await presets.saveAs({
      name: 'Guitar',
      toolIds: ['metronome', 'tuner'],
      source: { kind: 'all' },
    });
    await settings.set(a4, 'preset', 441, { preset: p.id });
    const payload = buildPresetPayload(settings, p);
    expect(payload).toMatchObject({
      app: SHARE_APP,
      v: 1,
      name: 'Guitar',
      tools: ['metronome', 'tuner'],
    });
    expect(payload.entries).toEqual(
      expect.arrayContaining([
        { id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 140 },
        { id: 'core.toolMode', level: 'tool', tool: 'tuner', value: 'play' },
        { id: 'tuner.a4', level: 'preset', value: 441 },
      ]),
    );
    expect(payload.entries).toHaveLength(3);
  });

  it('shares the current configuration of All tools', async () => {
    const { settings } = setup();
    await settings.set(bpm, 'tool', 90, { tool: 'metronome' });
    await settings.set(bpm, 'tool', 70, { tool: 'drone' });
    const payload = buildPayload(settings, {
      name: 'Now',
      toolIds: ['metronome'],
      source: { kind: 'all' },
    });
    expect(payload.entries).toEqual([
      { id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 90 },
    ]);
  });

  it('link -> preview -> confirm creates an equal preset', async () => {
    const a = setup();
    await a.settings.set(bpm, 'tool', 140, { tool: 'metronome' });
    await a.settings.set(toolMode, 'tool', 'play', { tool: 'tuner' });
    const p = await a.presets.saveAs({
      name: 'Guitar',
      toolIds: ['tuner', 'metronome'],
      source: { kind: 'all' },
    });
    const { link, fits } = await makeLink(buildPresetPayload(a.settings, p), BASE);
    expect(fits).toBe(true);

    const b = setup();
    const checked = await previewShare(link, b.settings, TOOLS);
    expect(checked.preview).toEqual({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      name: 'Guitar',
      tools: ['tuner', 'metronome'],
      unknownTools: [],
      entryCount: 2,
      skippedCount: 0,
    });
    expect(b.presets.list()).toHaveLength(0); // preview changes nothing
    const added = await applyShare(b.presets, checked);
    expect(b.presets.list()).toHaveLength(1);
    expect(added).toMatchObject({ name: 'Guitar', toolIds: ['tuner', 'metronome'] });
    expect(b.settings.get(bpm, { preset: added.id, tool: 'metronome' })).toBe(140);
    expect(b.settings.get(toolMode, { preset: added.id, tool: 'tuner' })).toBe('play');
  });

  it('imports a file and lets the name be changed', async () => {
    const a = setup();
    await a.settings.set(bpm, 'tool', 120, { tool: 'metronome' });
    const text = payloadToFileText(
      buildPayload(a.settings, { name: 'F', toolIds: ['metronome'], source: { kind: 'all' } }),
    );
    const b = setup();
    const added = await applyShare(
      b.presets,
      await previewShare(text, b.settings, TOOLS),
      ' Mine ',
    );
    expect(added.name).toBe('Mine');
    expect(b.settings.get(bpm, { preset: added.id, tool: 'metronome' })).toBe(120);
  });

  it('drops unknown tools, unknown settings, wrong levels and invalid values, and counts them', async () => {
    const { settings } = setup();
    const raw = {
      app: SHARE_APP,
      v: 1,
      name: 'N',
      tools: ['metronome', 'ghost', 3],
      entries: [
        { id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 100 },
        { id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 9999 },
        { id: 'metronome.bpm', level: 'tool', tool: 'ghost', value: 100 },
        { id: 'nope.nothing', level: 'tool', tool: 'metronome', value: 1 },
        { id: 'core.theme', level: 'preset', value: 'dark' },
        { id: 'core.theme', level: 'app', value: 'dark' },
        'junk',
      ],
    };
    const { preview } = await previewShare(JSON.stringify(raw), settings, TOOLS);
    expect(preview).toMatchObject({
      tools: ['metronome'],
      unknownTools: ['ghost'],
      entryCount: 1,
      skippedCount: 6,
    });
  });

  it('rejects other formats, newer versions and presets with no known tool', async () => {
    const { settings } = setup();
    const ok = { app: SHARE_APP, v: 1, name: 'N', tools: ['tuner'], entries: [] };
    await expect(previewShare('hello', settings, TOOLS)).rejects.toMatchObject({ code: 'format' });
    await expect(previewShare('{bad', settings, TOOLS)).rejects.toMatchObject({ code: 'format' });
    await expect(
      previewShare(JSON.stringify({ ...ok, app: 'x' }), settings, TOOLS),
    ).rejects.toMatchObject({ code: 'format' });
    await expect(
      previewShare(JSON.stringify({ ...ok, v: 2 }), settings, TOOLS),
    ).rejects.toMatchObject({ code: 'version' });
    await expect(
      previewShare(JSON.stringify({ ...ok, name: ' ' }), settings, TOOLS),
    ).rejects.toMatchObject({ code: 'format' });
    await expect(
      previewShare(JSON.stringify({ ...ok, tools: ['ghost'] }), settings, TOOLS),
    ).rejects.toMatchObject({ code: 'empty' });
  });
});

describe('share link length', () => {
  // Measured with the compressed link under BASE-like URL. Printed so a run shows the numbers.
  it('measures typical links and falls back to file when longer than the limit', async () => {
    const { settings } = setup();
    const tools = ['metronome', 'tuner', 'drone'];
    // Typical: 3 tools, each with a mode and a few values.
    for (const t of tools) await settings.set(toolMode, 'tool', 'mode-a', { tool: t });
    await settings.set(bpm, 'tool', 132, { tool: 'metronome' });
    await settings.set(a4, 'tool', 442, { tool: 'tuner' });
    const typical = await makeLink(
      buildPayload(settings, { name: 'Guitar practice', toolIds: tools, source: { kind: 'all' } }),
      'https://dasch0682.github.io/mustrain/',
    );
    console.info(`typical link length: ${typical.link.length}`);
    expect(typical.fits).toBe(true);

    // Large: a json setting with many structured values (not compressible text).
    const big: SettingDef = {
      id: 'tuner.big',
      type: 'json',
      default: [],
      levels: ['app', 'tool'],
      labelKey: 'x',
    };
    settings.register(big);
    const noise = Array.from({ length: 400 }, (_, i) => ({
      k: (i * 7919) % 10007,
      s: `n${(i * 104729) % 99991}`,
    }));
    await settings.set(big, 'tool', noise, { tool: 'tuner' });
    const large = await makeLink(
      buildPayload(settings, { name: 'Big', toolIds: tools, source: { kind: 'all' } }),
      'https://dasch0682.github.io/mustrain/',
    );
    console.info(`large link length: ${large.link.length}`);
    expect(large.link.length).toBeGreaterThan(MAX_LINK_LENGTH);
    expect(large.fits).toBe(false);
    // The file still holds everything.
    const file = await previewShare(
      payloadToFileText(
        buildPayload(settings, { name: 'Big', toolIds: tools, source: { kind: 'all' } }),
      ),
      settings,
      TOOLS,
    );
    expect(file.preview.entryCount).toBeGreaterThan(3);
  });
});

describe('share: settings schema version (T27, SPEC §13 D8)', () => {
  const ok = (extra: Record<string, unknown> = {}) => ({
    app: SHARE_APP,
    v: 1,
    name: 'N',
    tools: ['metronome'],
    entries: [{ id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 100 }],
    ...extra,
  });

  it('stamps every payload with the settings schema version and the app version', () => {
    const { settings } = setup();
    const p = buildPayload(settings, {
      name: 'F',
      toolIds: ['metronome'],
      source: { kind: 'all' },
    });
    expect(p.schemaVersion).toBe(SETTINGS_SCHEMA_VERSION);
    expect(p.appVersion).toMatch(/^\d+\.\d+\.\d+/);
    expect(JSON.parse(payloadToFileText(p))).toMatchObject({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
    });
  });

  it('loads the same version as is, with no upgrade note', async () => {
    const { settings } = setup();
    const { preview, payload } = await previewShare(
      JSON.stringify(ok({ schemaVersion: SETTINGS_SCHEMA_VERSION, appVersion: '1.2.3' })),
      settings,
      TOOLS,
    );
    expect(preview.upgradedFrom).toBeUndefined();
    expect(preview.newer).toBeUndefined();
    expect(payload).toMatchObject({ schemaVersion: SETTINGS_SCHEMA_VERSION, appVersion: '1.2.3' });
  });

  it('treats a link made before versioning as version 0 and migrates it', async () => {
    const { settings } = setup();
    const { preview, payload } = await previewShare(JSON.stringify(ok()), settings, TOOLS);
    expect(preview).toMatchObject({ upgradedFrom: 0, schemaVersion: SETTINGS_SCHEMA_VERSION });
    expect(payload.schemaVersion).toBe(SETTINGS_SCHEMA_VERSION);
    expect(preview.entryCount).toBe(1);
  });

  it('refuses a newer version by default and loads it only when told to (unknown settings ignored)', async () => {
    const { settings } = setup();
    const newer = JSON.stringify(
      ok({
        schemaVersion: SETTINGS_SCHEMA_VERSION + 1,
        appVersion: '9.0.0',
        entries: [
          { id: 'metronome.bpm', level: 'tool', tool: 'metronome', value: 100 },
          { id: 'future.setting', level: 'tool', tool: 'metronome', value: 1 },
        ],
      }),
    );
    await expect(previewShare(newer, settings, TOOLS)).rejects.toMatchObject({ code: 'newer' });
    const { preview } = await previewShare(newer, settings, TOOLS, { allowNewer: true });
    expect(preview).toMatchObject({ newer: true, entryCount: 1, skippedCount: 1 });
  });

  it('rejects a version that is not a whole number', async () => {
    const { settings } = setup();
    for (const bad of ['x', -1, 1.5, null]) {
      await expect(
        previewShare(JSON.stringify(ok({ schemaVersion: bad })), settings, TOOLS),
      ).rejects.toMatchObject({ code: 'format' });
    }
  });

  it('a link built here round-trips through the same check', async () => {
    const a = setup();
    await a.settings.set(bpm, 'tool', 120, { tool: 'metronome' });
    const { link } = await makeLink(
      buildPayload(a.settings, { name: 'F', toolIds: ['metronome'], source: { kind: 'all' } }),
      'https://x.test/mustrain/',
    );
    const b = setup();
    const { preview } = await previewShare(link, b.settings, TOOLS);
    expect(preview.upgradedFrom).toBeUndefined();
    expect(preview.entryCount).toBe(1);
  });
});

describe('share: memory link size (D31)', () => {
  it('a memory holding every tool value and the Notes and tuning values fits in a link', async () => {
    const settings = createSettingsEngine();
    registerAppSettings(settings, createAppToolRegistry());
    const presets = createPresets({ settings, newId: () => 'm1' });
    const toolIds = ['tuner', 'metronome', 'drone'];
    // Every value stored, as if each setting had been changed once.
    for (const def of settings.listDefs()) {
      const tool = toolIds.find((id) => def.id.startsWith(`${id}.`));
      if (tool && def.levels.includes('tool')) {
        await settings.set(def, 'tool', def.default, { tool });
      }
    }
    for (const tool of toolIds) await settings.set(toolMode, 'tool', 'listen', { tool });
    const memory = await presets.saveAs({
      name: 'A long memory name',
      toolIds,
      source: { kind: 'all' },
    });
    const { link, fits } = await makeLink(
      buildPresetPayload(settings, memory),
      'https://dasch0682.github.io/music-tools/',
    );
    console.log('memory link length', link.length);
    expect(link.length).toBeLessThan(MAX_LINK_LENGTH);
    expect(fits).toBe(true);
  });
});

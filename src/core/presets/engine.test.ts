import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createSettingsEngine, openSettings, type SettingDef } from '../settings';
import { createStubStorage, openStorage } from '../storage';
import { createPresets, openAppPresets, openPresets } from './engine';
import { toolMode } from './settings';

const bpm: SettingDef<number> = {
  id: 'metronome.bpm',
  type: 'number',
  default: 100,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'metronome.bpm',
};
const a4: SettingDef<number> = {
  id: 'tuner.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool'],
  labelKey: 'tuner.a4',
};

function setup() {
  const settings = createSettingsEngine();
  settings.register(bpm);
  settings.register(a4);
  settings.register(toolMode);
  let n = 0;
  const storage = createStubStorage();
  const presets = createPresets({ settings, storage, newId: () => `p${++n}` });
  return { settings, storage, presets };
}

describe('presets: save as preset', () => {
  it('copies tools, modes and tool values from All tools; later changes in All tools stay out', async () => {
    const { settings, presets } = setup();
    await settings.set(bpm, 'tool', 140, { tool: 'metronome' });
    await settings.set(a4, 'tool', 442, { tool: 'tuner' });
    await settings.set(toolMode, 'tool', 'play', { tool: 'tuner' });
    const p = await presets.saveAs({
      name: ' Guitar ',
      toolIds: ['metronome', 'tuner'],
      source: { kind: 'all' },
    });
    expect(p).toMatchObject({ id: 'p1', name: 'Guitar', toolIds: ['metronome', 'tuner'] });
    expect(settings.get(bpm, { preset: 'p1', tool: 'metronome' })).toBe(140);
    expect(settings.get(a4, { preset: 'p1', tool: 'tuner' })).toBe(442);
    expect(settings.get(toolMode, { preset: 'p1', tool: 'tuner' })).toBe('play');
    await settings.set(bpm, 'tool', 90, { tool: 'metronome' });
    expect(settings.get(bpm, { preset: 'p1', tool: 'metronome' })).toBe(140);
  });

  it('copies only the chosen tools', async () => {
    const { settings, presets } = setup();
    await settings.set(bpm, 'tool', 140, { tool: 'metronome' });
    await settings.set(a4, 'tool', 442, { tool: 'tuner' });
    await presets.saveAs({ name: 'M', toolIds: ['metronome'], source: { kind: 'all' } });
    expect(settings.get(a4, { preset: 'p1', tool: 'tuner' })).toBe(440);
    expect(settings.entries({ preset: 'p1' })).toHaveLength(1);
  });

  it('saves from an existing preset, with its preset-level values', async () => {
    const { settings, presets } = setup();
    await presets.saveAs({ name: 'A', toolIds: ['tuner'], source: { kind: 'all' } });
    await settings.set(a4, 'preset', 432, { preset: 'p1' });
    await settings.set(a4, 'tool', 435, { preset: 'p1', tool: 'tuner' });
    await presets.saveAs({ name: 'B', toolIds: ['tuner'], source: { kind: 'preset', id: 'p1' } });
    expect(settings.get(a4, { preset: 'p2' })).toBe(432);
    expect(settings.get(a4, { preset: 'p2', tool: 'tuner' })).toBe(435);
  });

  it('rejects an empty name, no tools and an unknown source', async () => {
    const { presets } = setup();
    const all = { kind: 'all' } as const;
    await expect(presets.saveAs({ name: '  ', toolIds: ['a'], source: all })).rejects.toThrow();
    await expect(presets.saveAs({ name: 'x', toolIds: [], source: all })).rejects.toThrow();
    await expect(
      presets.saveAs({ name: 'x', toolIds: ['a'], source: { kind: 'preset', id: 'nope' } }),
    ).rejects.toThrow();
    expect(presets.list()).toEqual([]);
  });
});

describe('presets: manage', () => {
  async function three() {
    const s = setup();
    for (const name of ['A', 'B', 'C']) {
      await s.presets.saveAs({ name, toolIds: ['tuner'], source: { kind: 'all' } });
    }
    return s;
  }
  const names = (p: ReturnType<typeof setup>['presets']) => p.list().map((x) => x.name);

  it('renames', async () => {
    const { presets } = await three();
    await presets.rename('p2', ' Bee ');
    expect(names(presets)).toEqual(['A', 'Bee', 'C']);
    await expect(presets.rename('p2', '')).rejects.toThrow();
    await expect(presets.rename('zzz', 'x')).rejects.toThrow();
  });

  it('duplicates with its settings, right after the original, independent of it', async () => {
    const { presets, settings } = await three();
    await settings.set(a4, 'tool', 433, { preset: 'p1', tool: 'tuner' });
    const copy = await presets.duplicate('p1', 'A copy');
    expect(names(presets)).toEqual(['A', 'A copy', 'B', 'C']);
    expect(presets.list().map((p) => p.order)).toEqual([0, 1, 2, 3]);
    expect(settings.get(a4, { preset: copy.id, tool: 'tuner' })).toBe(433);
    await settings.set(a4, 'tool', 434, { preset: copy.id, tool: 'tuner' });
    expect(settings.get(a4, { preset: 'p1', tool: 'tuner' })).toBe(433);
  });

  it('deletes the preset and its settings, not those of others or All tools', async () => {
    const { presets, settings } = await three();
    await settings.set(a4, 'tool', 433, { preset: 'p1', tool: 'tuner' });
    await settings.set(a4, 'preset', 431, { preset: 'p1' });
    await settings.set(a4, 'tool', 437, { preset: 'p2', tool: 'tuner' });
    await settings.set(a4, 'tool', 438, { tool: 'tuner' });
    await presets.remove('p1');
    expect(names(presets)).toEqual(['B', 'C']);
    expect(presets.list().map((p) => p.order)).toEqual([0, 1]);
    expect(settings.entries({ preset: 'p1' })).toEqual([]);
    expect(settings.get(a4, { preset: 'p2', tool: 'tuner' })).toBe(437);
    expect(settings.get(a4, { tool: 'tuner' })).toBe(438);
  });

  it('reorders, clamping the target index', async () => {
    const { presets } = await three();
    await presets.move('p3', 0);
    expect(names(presets)).toEqual(['C', 'A', 'B']);
    await presets.move('p3', 99);
    expect(names(presets)).toEqual(['A', 'B', 'C']);
    await presets.move('p1', 1);
    expect(names(presets)).toEqual(['B', 'A', 'C']);
  });

  it('notifies subscribers at once and on change, until unsubscribed', async () => {
    const { presets } = setup();
    const seen: number[] = [];
    const off = presets.subscribe((l) => seen.push(l.length));
    await presets.saveAs({ name: 'A', toolIds: ['t'], source: { kind: 'all' } });
    off();
    await presets.saveAs({ name: 'B', toolIds: ['t'], source: { kind: 'all' } });
    expect(seen).toEqual([0, 1]);
  });

  it('returns copies', async () => {
    const { presets } = await three();
    const first = presets.list()[0];
    if (first) first.name = 'hacked';
    presets.get('p1')?.toolIds.push('x');
    expect(presets.get('p1')).toMatchObject({ name: 'A', toolIds: ['tuner'] });
  });
});

describe('presets: persistence', () => {
  it('reloads name, tools and order from storage, after rename, move and delete', async () => {
    const { presets, storage, settings } = setup();
    for (const name of ['A', 'B', 'C']) {
      await presets.saveAs({ name, toolIds: ['tuner', 'metronome'], source: { kind: 'all' } });
    }
    await presets.rename('p1', 'Alpha');
    await presets.move('p3', 0);
    await presets.remove('p2');
    const again = await openPresets(storage, settings);
    expect(again.list()).toEqual([
      { id: 'p3', name: 'C', toolIds: ['tuner', 'metronome'], order: 0 },
      { id: 'p1', name: 'Alpha', toolIds: ['tuner', 'metronome'], order: 1 },
    ]);
  });

  it('ignores malformed stored items', async () => {
    const { storage, settings } = setup();
    await storage.put('presets', { id: 'bad' });
    await storage.put('presets', { id: 'ok', name: 'Ok', toolIds: ['t'], order: 0 });
    expect((await openPresets(storage, settings)).list().map((p) => p.id)).toEqual(['ok']);
  });

  it('falls back to memory when storage cannot be opened', async () => {
    const { settings } = setup();
    const seen: unknown[] = [];
    const presets = await openAppPresets(
      () => Promise.reject(new Error('blocked')),
      settings,
      (e) => seen.push(e),
    );
    await presets.saveAs({ name: 'A', toolIds: ['t'], source: { kind: 'all' } });
    expect(presets.list()).toHaveLength(1);
    expect(seen).toHaveLength(1);
  });
});

describe('presets: IndexedDB round trip', () => {
  it('keeps presets, their order and their settings after reopening', async () => {
    const deps = { indexedDB: new IDBFactory() };
    const storage = await openStorage(deps);
    const settings = await openSettings(storage);
    settings.register(bpm);
    settings.register(toolMode);
    const presets = await openPresets(storage, settings);
    await settings.set(bpm, 'tool', 150, { tool: 'metronome' });
    await settings.set(toolMode, 'tool', 'b', { tool: 'metronome' });
    const a = await presets.saveAs({ name: 'A', toolIds: ['metronome'], source: { kind: 'all' } });
    const b = await presets.duplicate(a.id, 'B');
    await presets.move(b.id, 0);

    const storage2 = await openStorage(deps);
    const settings2 = await openSettings(storage2);
    settings2.register(bpm);
    settings2.register(toolMode);
    const presets2 = await openPresets(storage2, settings2);
    expect(presets2.list().map((p) => p.name)).toEqual(['B', 'A']);
    expect(settings2.get(bpm, { preset: b.id, tool: 'metronome' })).toBe(150);
    expect(settings2.get(toolMode, { preset: a.id, tool: 'metronome' })).toBe('b');
    await presets2.remove(a.id);
    expect(settings2.entries({ preset: a.id })).toEqual([]);
    expect((await openSettings(await openStorage(deps))).entries({ preset: a.id })).toEqual([]);
  });
});

describe('presets: memories (D31)', () => {
  const music: SettingDef<number> = {
    id: 'core.music.a4',
    type: 'number',
    default: 440,
    levels: ['app', 'preset', 'tool'],
    labelKey: 'core.music.a4',
  };
  const keyboard: SettingDef<boolean> = {
    id: 'core.handsfree.keyboard',
    type: 'boolean',
    default: true,
    levels: ['app', 'preset', 'tool'],
    labelKey: 'core.handsfree.keyboard',
  };
  function mem() {
    const s = setup();
    s.settings.register(music);
    s.settings.register(keyboard);
    return s;
  }

  it('records the whole-app music values, leaves hands-free out', async () => {
    const { settings, presets } = mem();
    await settings.set(music, 'app', 415);
    await settings.set(keyboard, 'tool', false, { tool: 'metronome' });
    await settings.set(bpm, 'tool', 90, { tool: 'metronome' });
    await presets.saveAs({ name: 'B', toolIds: ['metronome'], source: { kind: 'all' } });
    expect(settings.get(music, { preset: 'p1' })).toBe(415);
    expect(settings.entries({ preset: 'p1', id: 'core.handsfree.keyboard' })).toEqual([]);
  });

  it('recall replaces the tool values and the music values, keeps hands-free', async () => {
    const { settings, presets } = mem();
    await settings.set(bpm, 'tool', 90, { tool: 'metronome' });
    await presets.saveAs({ name: 'B', toolIds: ['metronome'], source: { kind: 'all' } });
    await settings.set(bpm, 'tool', 150, { tool: 'metronome' });
    await settings.set(toolMode, 'tool', 'x', { tool: 'metronome' });
    await settings.set(music, 'app', 442);
    await settings.set(keyboard, 'tool', false, { tool: 'metronome' });
    await presets.recall('p1');
    expect(settings.get(bpm, { tool: 'metronome' })).toBe(90);
    expect(settings.get(toolMode, { tool: 'metronome' })).toBe('');
    expect(settings.get(music)).toBe(440);
    expect(settings.get(keyboard, { tool: 'metronome' })).toBe(false);
  });

  it('update records the current values', async () => {
    const { settings, presets } = mem();
    await settings.set(bpm, 'tool', 90, { tool: 'metronome' });
    await presets.saveAs({ name: 'B', toolIds: ['metronome'], source: { kind: 'all' } });
    await settings.set(bpm, 'tool', 120, { tool: 'metronome' });
    await presets.update('p1');
    expect(settings.get(bpm, { preset: 'p1', tool: 'metronome' })).toBe(120);
  });
});

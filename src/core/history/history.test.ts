import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { createPresets, openPresets, type PresetsApi } from '../presets';
import {
  APP_VERSION,
  NewerVersionError,
  SETTINGS_SCHEMA_VERSION,
  prepareLoad,
  type SettingsDoc,
} from '../schema';
import {
  createSettingsEngine,
  openSettings,
  type SettingDef,
  type SettingEntry,
  type SettingsApi,
} from '../settings';
import { createStubStorage, openStorage, type StorageApi, type StoredItem } from '../storage';
import { createSettingsHistory, openHistory, type SettingsHistoryApi } from './history';
import { HistoryError, MAX_SAFETY_SNAPSHOTS } from './types';

const defs: SettingDef[] = [
  {
    id: 'a.n',
    type: 'number',
    default: 1,
    levels: ['app', 'preset', 'tool', 'piece'],
    labelKey: 'x',
  },
  { id: 'core.toolMode', type: 'string', default: '', levels: ['tool'], labelKey: 'x' },
];
const app = (value: number): SettingEntry => ({ id: 'a.n', level: 'app', scope: {}, value });

interface Rig {
  storage: StorageApi;
  settings: SettingsApi;
  presets: PresetsApi;
  history: SettingsHistoryApi;
  clock: { now: number };
}
async function rig(storage: StorageApi = createStubStorage()): Promise<Rig> {
  const settings = await openSettings(storage);
  defs.forEach((d) => settings.register(d));
  const presets = await openPresets(storage, settings);
  const clock = { now: 1_000_000 };
  let n = 0;
  const history = await openHistory(storage, settings, presets, {
    now: () => (clock.now += 1000),
    newId: () => `h${++n}`,
  });
  return { storage, settings, presets, history, clock };
}
/** A payload as a loaded settings file would give it. */
const loaded = (
  r: Rig,
  entries: SettingEntry[],
  presets: unknown[] = [],
  extra: Partial<SettingsDoc> = {},
) =>
  r.history.prepare({
    schemaVersion: SETTINGS_SCHEMA_VERSION,
    entries,
    presets,
    ...extra,
  });

describe('settings history: safety snapshots', () => {
  it('snapshots the current settings and presets, stamped with both versions', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    await r.presets.saveAs({ name: 'Warm-up', toolIds: ['tuner'], source: { kind: 'all' } });
    const item = await r.history.snapshot('import');
    expect(item).toMatchObject({
      kind: 'safety',
      reason: 'import',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      entryCount: 1,
      presetCount: 1,
    });
    const stored = await r.storage.list<StoredItem & Record<string, unknown>>('history');
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      entries: [app(5)],
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      appVersion: APP_VERSION,
    });
  });

  it('keeps the last 10 safety snapshots and removes the oldest first', async () => {
    const r = await rig();
    const made: string[] = [];
    for (let i = 0; i < MAX_SAFETY_SNAPSHOTS + 3; i++) {
      made.push((await r.history.snapshot('import')).id);
    }
    expect(r.history.list().map((i) => i.id)).toEqual(made.slice(3).reverse());
    expect((await r.storage.list('history')).map((i) => i.id).sort()).toEqual(made.slice(3).sort());
  });

  it('never removes named entries when trimming snapshots', async () => {
    const r = await rig();
    const kept = await r.history.keep(loaded(r, [app(2)]), { name: 'Mine' });
    for (let i = 0; i < 15; i++) await r.history.snapshot('import');
    const items = r.history.list();
    expect(items.filter((i) => i.kind === 'safety')).toHaveLength(MAX_SAFETY_SNAPSHOTS);
    expect(items.some((i) => i.id === kept.id)).toBe(true);
  });

  it('snapshots hold settings and presets only, never data, and are not counted as data', async () => {
    const r = await rig();
    await r.storage.put('takes', { id: 't1' });
    await r.storage.putData(new Blob(['audio bytes'], { type: 'audio/webm' }));
    await r.storage.whenSettled();
    const before = await r.storage.dataSpace();
    for (let i = 0; i < 4; i++) await r.history.snapshot('import');
    await r.history.keep(loaded(r, [app(3)]), { name: 'N' });
    const after = await r.storage.dataSpace();
    expect(after).toEqual(before);
    expect(await r.storage.listData()).toHaveLength(1);
    for (const rec of await r.storage.list<StoredItem & Record<string, unknown>>('history')) {
      expect(
        Object.keys(rec)
          .filter((k) => !['dataRefs', 'pieceId'].includes(k))
          .sort(),
      ).toEqual(expect.arrayContaining(['entries', 'presets', 'schemaVersion', 'appVersion']));
      expect(rec.dataRefs).toBeUndefined();
    }
  });
});

describe('settings history: accept as is', () => {
  it('takes a safety snapshot, replaces settings and presets, adds no named entry', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    const old = await r.presets.saveAs({
      name: 'Old',
      toolIds: ['tuner'],
      source: { kind: 'all' },
    });
    await r.settings.set('a.n', 'preset', 6, { preset: old.id });

    await r.history.accept(
      loaded(r, [app(9)], [{ id: 'new1', name: 'New', toolIds: ['tuner'], order: 0 }]),
    );
    expect(r.settings.entries()).toEqual([app(9)]);
    expect(r.presets.list().map((p) => p.id)).toEqual(['new1']);
    const items = r.history.list();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'safety',
      reason: 'accept',
      entryCount: 2,
      presetCount: 1,
    });
    expect(items.some((i) => i.kind === 'named')).toBe(false);
  });

  it('persists the new state, so a restart sees it (IndexedDB)', async () => {
    const factory = new IDBFactory();
    const first = await rig(await openStorage({ indexedDB: factory }));
    await first.settings.set('a.n', 'app', 5);
    await first.history.accept(
      loaded(first, [app(9)], [{ id: 'p', name: 'P', toolIds: ['tuner'], order: 0 }]),
    );
    const second = await rig(await openStorage({ indexedDB: factory }));
    expect(second.settings.entries()).toEqual([app(9)]);
    expect(second.presets.list().map((p) => p.name)).toEqual(['P']);
    expect(second.history.list().map((i) => i.reason)).toEqual(['accept']);
    expect(second.history.undoable()?.reason).toBe('accept');
  });

  it('tells subscribers of settings and presets', async () => {
    const r = await rig();
    const seen: number[] = [];
    r.settings.subscribe<number>('a.n', {}, (v) => seen.push(v));
    let presetCalls = 0;
    r.presets.subscribe(() => presetCalls++);
    await r.history.accept(loaded(r, [app(9)]));
    expect(seen).toEqual([1, 9]);
    expect(presetCalls).toBe(2);
  });

  it('changes nothing when the write fails', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    r.storage.bulk = async () => {
      throw new Error('quota');
    };
    await expect(r.history.accept(loaded(r, [app(9)]))).rejects.toMatchObject({ code: 'save' });
    expect(r.settings.get('a.n')).toBe(5);
    expect(r.history.list()).toEqual([]);
  });

  it('never touches data', async () => {
    const r = await rig();
    await r.storage.put('takes', { id: 't1' });
    const id = await r.storage.finalId(await r.storage.putData(new Blob(['x'])));
    await r.history.accept(loaded(r, [app(9)]));
    expect((await r.storage.list('takes')).map((i) => i.id)).toEqual(['t1']);
    expect((await r.storage.listData()).map((d) => d.id)).toEqual([id]);
  });
});

describe('settings history: keep in history', () => {
  it('stores a dated named entry with name and comment, and applies it', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    const entry = await r.history.keep(loaded(r, [app(9)], [], { appVersion: '0.0.9' }), {
      name: '  Teacher setup ',
      comment: ' from Anna ',
    });
    expect(entry).toMatchObject({
      kind: 'named',
      name: 'Teacher setup',
      comment: 'from Anna',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      createdAt: expect.any(Number),
    });
    expect(r.settings.get('a.n')).toBe(9);
    const kinds = r.history.list().map((i) => [i.kind, i.reason ?? null]);
    expect(kinds).toEqual(
      expect.arrayContaining([
        ['named', null],
        ['safety', 'keep'],
      ]),
    );
  });

  it('refuses an empty name and changes nothing', async () => {
    const r = await rig();
    await expect(r.history.keep(loaded(r, [app(9)]), { name: '  ' })).rejects.toMatchObject({
      code: 'name',
    });
    expect(r.history.list()).toEqual([]);
    expect(r.settings.entries()).toEqual([]);
  });
});

describe('settings history: going back', () => {
  it('takes a safety snapshot first, then restores the entry', async () => {
    const r = await rig();
    const named = await r.history.keep(loaded(r, [app(2)]), { name: 'Two' });
    await r.settings.set('a.n', 'app', 7);
    const before = r.history.list().length;
    await r.history.goBack(named.id);
    expect(r.settings.get('a.n')).toBe(2);
    const items = r.history.list();
    expect(items).toHaveLength(before + 1);
    const snap = items[0];
    expect(snap).toMatchObject({ kind: 'safety', reason: 'goBack', entryCount: 1 });
    // The snapshot holds what was current before going back: it can bring 7 back.
    await r.history.goBack(snap?.id ?? '');
    expect(r.settings.get('a.n')).toBe(7);
  });

  it('can go back to a safety snapshot too', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    await r.history.accept(loaded(r, [app(9)]));
    const snap = r.history.list().find((i) => i.reason === 'accept');
    await r.history.goBack(snap?.id ?? '');
    expect(r.settings.get('a.n')).toBe(5);
  });

  it('migrates an older entry and returns its notices', async () => {
    const storage = createStubStorage();
    await storage.put('history', {
      id: 'old',
      kind: 'named',
      name: 'Old',
      createdAt: 1,
      schemaVersion: 0,
      appVersion: '0.0.0',
      entries: [app(4)],
      presets: [],
    } as never);
    const r = await rig(storage);
    const load = await r.history.goBack('old');
    expect(load.notices).toEqual([{ kind: 'upgraded', from: 0, to: SETTINGS_SCHEMA_VERSION }]);
    expect(r.settings.get('a.n')).toBe(4);
  });

  it('refuses an entry made by a newer version unless told to go back anyway', async () => {
    const storage = createStubStorage();
    await storage.put('history', {
      id: 'future',
      kind: 'named',
      name: 'Future',
      createdAt: 1,
      schemaVersion: SETTINGS_SCHEMA_VERSION + 1,
      appVersion: '9.0.0',
      entries: [app(4), { id: 'future.x', level: 'app', scope: {}, value: 1 }],
      presets: [],
    } as never);
    const r = await rig(storage);
    await expect(r.history.goBack('future')).rejects.toBeInstanceOf(NewerVersionError);
    expect(r.history.list().filter((i) => i.kind === 'safety')).toEqual([]);
    const load = await r.history.goBack('future', { allowNewer: true });
    expect(load.notices.map((n) => n.kind)).toEqual(['newer', 'unknown-settings']);
    expect(r.settings.entries()).toEqual([app(4)]);
  });

  it('rejects an unknown id', async () => {
    const r = await rig();
    await expect(r.history.goBack('nope')).rejects.toBeInstanceOf(HistoryError);
  });
});

describe('settings history: undo after Accept as is', () => {
  it('is available after accepting and brings the old settings back', async () => {
    const r = await rig();
    expect(r.history.undoable()).toBeUndefined();
    await r.settings.set('a.n', 'app', 5);
    await r.history.accept(loaded(r, [app(9)]));
    expect(r.history.undoable()).toBeDefined();
    await r.history.undo();
    expect(r.settings.get('a.n')).toBe(5);
  });

  it('stays available through other actions until the next Accept as is, which replaces it', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    await r.history.accept(loaded(r, [app(9)]));
    const first = r.history.undoable();
    await r.history.snapshot('import');
    const named = await r.history.keep(loaded(r, [app(11)]), { name: 'K' });
    expect(r.history.undoable()?.id).toBe(first?.id);
    await r.history.goBack(named.id);
    expect(r.history.undoable()?.id).toBe(first?.id);

    await r.history.accept(loaded(r, [app(12)]));
    const second = r.history.undoable();
    expect(second?.id).not.toBe(first?.id);
    await r.history.undo();
    // Back to what was current before the second accept (11), not before the first.
    expect(r.settings.get('a.n')).toBe(11);
  });

  it('takes a safety snapshot first, is used up once, and fails when there is nothing to undo', async () => {
    const r = await rig();
    await expect(r.history.undo()).rejects.toMatchObject({ code: 'nothing-to-undo' });
    await r.history.accept(loaded(r, [app(9)]));
    await r.history.undo();
    expect(r.history.list()[0]).toMatchObject({ kind: 'safety', reason: 'undo', entryCount: 1 });
    expect(r.history.undoable()).toBeUndefined();
    await expect(r.history.undo()).rejects.toMatchObject({ code: 'nothing-to-undo' });
  });

  it('survives a restart', async () => {
    const factory = new IDBFactory();
    const a = await rig(await openStorage({ indexedDB: factory }));
    await a.settings.set('a.n', 'app', 5);
    await a.history.accept(loaded(a, [app(9)]));
    const b = await rig(await openStorage({ indexedDB: factory }));
    await b.history.undo();
    expect(b.settings.get('a.n')).toBe(5);
  });
});

describe('settings history: manager operations', () => {
  it('lists named entries and safety snapshots, newest first, with versions and counts', async () => {
    const r = await rig();
    const n = await r.history.keep(loaded(r, [app(2)]), { name: 'Two', comment: 'c' });
    await r.history.snapshot('import');
    const items = r.history.list();
    expect(items.map((i) => i.kind)).toEqual(['safety', 'named', 'safety']);
    expect(items.find((i) => i.id === n.id)).toMatchObject({
      name: 'Two',
      comment: 'c',
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      entryCount: 1,
    });
    // Newest first.
    const times = items.map((i) => i.createdAt);
    expect(times).toEqual([...times].sort((a, b) => b - a));
  });

  it('edits name and comment of a named entry (and can clear the comment)', async () => {
    const r = await rig();
    const n = await r.history.keep(loaded(r, [app(2)]), { name: 'Two', comment: 'c' });
    await r.history.edit(n.id, { name: ' Deux ', comment: 'd' });
    expect(r.history.list().find((i) => i.id === n.id)).toMatchObject({
      name: 'Deux',
      comment: 'd',
    });
    await r.history.edit(n.id, { name: 'Deux' });
    expect(r.history.list().find((i) => i.id === n.id)?.comment).toBeUndefined();
    expect((await r.storage.get<StoredItem & Record<string, unknown>>('history', n.id))?.name).toBe(
      'Deux',
    );
    await expect(r.history.edit(n.id, { name: ' ' })).rejects.toMatchObject({ code: 'name' });
    const snap = r.history.list().find((i) => i.kind === 'safety');
    await expect(r.history.edit(snap?.id ?? '', { name: 'x' })).rejects.toBeInstanceOf(
      HistoryError,
    );
  });

  it('deletes named entries and safety snapshots, and nothing else changes', async () => {
    const r = await rig();
    const n = await r.history.keep(loaded(r, [app(2)]), { name: 'Two' });
    const snap = r.history.list().find((i) => i.kind === 'safety');
    await r.history.remove(n.id);
    await r.history.remove(snap?.id ?? '');
    expect(r.history.list()).toEqual([]);
    expect(await r.storage.list('history')).toEqual([]);
    expect(r.settings.get('a.n')).toBe(2);
    await expect(r.history.remove(n.id)).rejects.toBeInstanceOf(HistoryError);
  });

  it('tells subscribers at once and after every change', async () => {
    const r = await rig();
    const lengths: number[] = [];
    const off = r.history.subscribe((items) => lengths.push(items.length));
    await r.history.snapshot('import');
    await r.history.snapshot('import');
    off();
    await r.history.snapshot('import');
    expect(lengths).toEqual([0, 1, 2]);
  });

  it('exports the current settings and presets as a settings file', async () => {
    const r = await rig();
    await r.settings.set('a.n', 'app', 5);
    await r.presets.saveAs({ name: 'P', toolIds: ['tuner'], source: { kind: 'all' } });
    const file = r.history.exportFile(new Date('2026-12-07T00:00:00Z'));
    expect(file).toMatchObject({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      entries: [app(5)],
    });
    expect(file.presets.map((p) => p.name)).toEqual(['P']);
  });
});

describe('settings history: in-memory engines', () => {
  it('reload replaces settings and presets without writing', () => {
    const settings = createSettingsEngine();
    defs.forEach((d) => settings.register(d));
    const presets = createPresets({ settings });
    settings.reload([app(8)]);
    expect(settings.get('a.n')).toBe(8);
    presets.reload([{ id: 'p', name: 'P', toolIds: ['t'], order: 0 }, { bad: 1 } as never]);
    expect(presets.list().map((p) => p.id)).toEqual(['p']);
    // `createSettingsHistory` works over any storage, here the stub one.
    const h = createSettingsHistory({ settings, presets, storage: createStubStorage() });
    expect(prepareLoad({ schemaVersion: 1, entries: [], presets: [] }, settings).state).toEqual({
      entries: [],
      presets: [],
    });
    expect(h.list()).toEqual([]);
  });
});

import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it, vi } from 'vitest';
import { createStubStorage, openStorage, type StorageOp } from '../storage';
import {
  createSettingsEngine,
  entryKey,
  isValidValue,
  openAppSettings,
  openSettings,
  toStored,
} from './engine';
import type { SettingDef, SettingsApi } from './types';

const a4: SettingDef<number> = {
  id: 'core.a4',
  type: 'number',
  default: 440,
  levels: ['app', 'preset', 'tool', 'piece'],
  labelKey: 'core.settings.a4',
  min: 400,
  max: 480,
};
const theme: SettingDef<string> = {
  id: 'core.theme',
  type: 'enum',
  default: 'system',
  levels: ['app', 'preset', 'tool'],
  labelKey: 'core.settings.theme',
  options: [
    { value: 'system', labelKey: 'x.system' },
    { value: 'light', labelKey: 'x.light' },
    { value: 'dark', labelKey: 'x.dark' },
  ],
};
const appOnly: SettingDef<boolean> = {
  id: 'core.flag',
  type: 'boolean',
  default: false,
  levels: ['app'],
  labelKey: 'core.settings.flag',
};

const P1_TUNER = { preset: 'p1', tool: 'tuner' };
const ALL_TUNER = { tool: 'tuner' };

function engine(): SettingsApi {
  const s = createSettingsEngine();
  s.register(a4);
  s.register(theme);
  s.register(appOnly);
  return s;
}

describe('registry', () => {
  it('declares allowed levels per setting and rejects other levels', () => {
    const s = engine();
    expect(s.getDef('core.flag')?.levels).toEqual(['app']);
    expect(() => s.set(appOnly, 'preset', true, { preset: 'p1' })).toThrow(/cannot be set/);
    expect(() => s.setForAll(appOnly, 'tool', true, ALL_TUNER)).toThrow(/cannot be set/);
    expect(s.listDefs().map((d) => d.id)).toEqual(['core.a4', 'core.theme', 'core.flag']);
  });

  it('rejects duplicates, empty levels and invalid defaults', () => {
    const s = engine();
    expect(() => s.register(a4)).toThrow(/already/);
    expect(() => s.register({ ...appOnly, id: 'core.none', levels: [] })).toThrow(/no level/);
    expect(() => s.register({ ...a4, id: 'core.bad', default: 10 })).toThrow(/default/);
  });

  it('validates values against the definition', () => {
    const s = engine();
    expect(() => s.set(a4, 'app', 1000)).toThrow(/Invalid/);
    expect(() => s.set(a4, 'app', Number.NaN)).toThrow(/Invalid/);
    expect(() => s.set(theme, 'app', 'pink')).toThrow(/Invalid/);
    expect(() => s.set(appOnly, 'app', 'yes' as never)).toThrow(/Invalid/);
    expect(isValidValue({ ...a4, type: 'json' }, { a: [1, 'b', true] })).toBe(true);
    expect(isValidValue({ ...a4, type: 'json' }, { a: null })).toBe(false);
    const free: SettingDef = { ...appOnly, id: 'core.free', type: 'string', default: '' };
    expect(isValidValue(free, 'any')).toBe(true);
  });

  it('needs the scope key of the level', () => {
    const s = engine();
    expect(() => s.set(a4, 'preset', 441)).toThrow(/Scope/);
    expect(() => s.set(a4, 'tool', 441, { preset: 'p1' })).toThrow(/Scope/);
    expect(() => s.set(a4, 'piece', 441, P1_TUNER)).toThrow(/Scope/);
  });

  it('throws on unknown settings', () => {
    expect(() => engine().get('core.nope')).toThrow(/Unknown/);
  });
});

describe('SPEC §5: the most specific level that is set wins', () => {
  it('app → preset → tool → piece, else the default', async () => {
    const s = engine();
    const scope = { ...P1_TUNER, piece: 'pc1' };
    expect([s.get(a4, scope), s.source(a4, scope)]).toEqual([440, 'default']);
    await s.set(a4, 'app', 441);
    expect([s.get(a4, scope), s.source(a4, scope)]).toEqual([441, 'app']);
    await s.set(a4, 'preset', 442, scope);
    expect([s.get(a4, scope), s.source(a4, scope)]).toEqual([442, 'preset']);
    await s.set(a4, 'tool', 443, scope);
    expect([s.get(a4, scope), s.source(a4, scope)]).toEqual([443, 'tool']);
    await s.set(a4, 'piece', 444, scope);
    expect([s.get(a4, scope), s.source(a4, scope)]).toEqual([444, 'piece']);
  });

  it('a more specific level wins whatever the order of writes', async () => {
    const s = engine();
    await s.set(a4, 'tool', 443, P1_TUNER);
    await s.set(a4, 'app', 441);
    expect(s.get(a4, P1_TUNER)).toBe(443);
  });

  it('values stay in their scope (other preset, other tool)', async () => {
    const s = engine();
    await s.set(a4, 'preset', 442, { preset: 'p1' });
    await s.set(a4, 'tool', 443, P1_TUNER);
    expect(s.get(a4, { preset: 'p1', tool: 'drone' })).toBe(442);
    expect(s.get(a4, { preset: 'p2', tool: 'tuner' })).toBe(440);
  });

  it('clear falls back to the next less specific level', async () => {
    const s = engine();
    await s.set(a4, 'app', 441);
    await s.set(a4, 'tool', 443, P1_TUNER);
    await s.clear(a4, 'tool', P1_TUNER);
    expect([s.get(a4, P1_TUNER), s.source(a4, P1_TUNER)]).toEqual([441, 'app']);
    await s.clear(a4, 'app');
    expect(s.source(a4, P1_TUNER)).toBe('default');
  });

  it('only levels the setting declares take part', () => {
    // A value stored at a level the definition no longer allows is ignored.
    const s = createSettingsEngine({
      entries: [{ id: 'core.flag', level: 'tool', scope: ALL_TUNER, value: true }],
    });
    s.register(appOnly);
    expect(s.get(appOnly, ALL_TUNER)).toBe(false);
  });

  it('a stored value that no longer fits its definition is skipped', () => {
    const s = createSettingsEngine({
      entries: [
        { id: 'core.a4', level: 'app', scope: {}, value: 441 },
        { id: 'core.a4', level: 'tool', scope: ALL_TUNER, value: 999 },
      ],
    });
    s.register(a4);
    expect([s.get(a4, ALL_TUNER), s.source(a4, ALL_TUNER)]).toEqual([441, 'app']);
  });
});

describe('SPEC §5: set for all', () => {
  async function filled() {
    const s = engine();
    await s.set(a4, 'preset', 442, { preset: 'p1' });
    await s.set(a4, 'preset', 442, { preset: 'p2' });
    await s.set(a4, 'tool', 443, P1_TUNER);
    await s.set(a4, 'tool', 443, { preset: 'p2', tool: 'tuner' });
    await s.set(a4, 'tool', 443, ALL_TUNER);
    await s.set(a4, 'piece', 444, { piece: 'pc1' });
    await s.set(theme, 'tool', 'dark', P1_TUNER); // other setting: untouched
    return s;
  }

  it('at app: overrides and clears every preset and tool value', async () => {
    const s = await filled();
    await s.setForAll(a4, 'app', 441);
    expect(s.entries({ id: 'core.a4' }).map((e) => e.level)).toEqual(['piece', 'app']);
    expect(s.get(a4, P1_TUNER)).toBe(441);
    expect(s.get(a4, ALL_TUNER)).toBe(441);
    expect(s.get(theme, P1_TUNER)).toBe('dark');
  });

  it('at a preset: clears only that preset’s tools', async () => {
    const s = await filled();
    await s.setForAll(a4, 'preset', 445, { preset: 'p1' });
    expect(s.get(a4, P1_TUNER)).toBe(445);
    expect(s.get(a4, { preset: 'p2', tool: 'tuner' })).toBe(443);
    expect(s.get(a4, ALL_TUNER)).toBe(443);
    expect(s.get(a4, { preset: 'p2', tool: 'drone' })).toBe(442);
  });

  it('never clears piece values (SPEC §13 D3)', async () => {
    const s = await filled();
    const piece = { ...P1_TUNER, piece: 'pc1' };
    await s.setForAll(a4, 'app', 441);
    await s.setForAll(a4, 'preset', 442, piece);
    await s.setForAll(a4, 'tool', 443, piece);
    expect(s.entries({ level: 'piece' })).toEqual([
      { id: 'core.a4', level: 'piece', scope: { piece: 'pc1' }, value: 444 },
    ]);
    expect(s.get(a4, piece)).toBe(444);
  });

  it('plain set does not clear lower levels', async () => {
    const s = await filled();
    await s.set(a4, 'app', 441);
    expect(s.get(a4, P1_TUNER)).toBe(443);
  });
});

describe('SPEC §5: All tools has no preset layer', () => {
  it('reads app, then the tool’s own remembered value', async () => {
    const s = engine();
    await s.set(a4, 'preset', 442, { preset: 'p1' });
    await s.set(a4, 'app', 441);
    expect([s.get(a4, ALL_TUNER), s.source(a4, ALL_TUNER)]).toEqual([441, 'app']);
    await s.set(a4, 'tool', 443, ALL_TUNER);
    expect(s.get(a4, ALL_TUNER)).toBe(443);
  });

  it('keeps per-tool memory separate from presets', async () => {
    const s = engine();
    await s.set(a4, 'tool', 443, ALL_TUNER);
    await s.set(a4, 'tool', 446, P1_TUNER);
    expect(s.get(a4, ALL_TUNER)).toBe(443);
    expect(s.get(a4, P1_TUNER)).toBe(446);
    expect(s.entries({ level: 'tool' }).map((e) => e.scope)).toEqual([ALL_TUNER, P1_TUNER]);
  });

  it('setting a preset value in All tools is not possible', () => {
    expect(() => engine().set(a4, 'preset', 442, ALL_TUNER)).toThrow(/Scope/);
  });
});

describe('subscribe', () => {
  it('fires at once, then on a change of value or source in its scope only', async () => {
    const s = engine();
    const seen: unknown[] = [];
    const off = s.subscribe(a4, P1_TUNER, (v, src) => seen.push([v, src]));
    await s.set(a4, 'tool', 443, { preset: 'p2', tool: 'tuner' });
    await s.set(a4, 'app', 441);
    await s.set(a4, 'preset', 441, { preset: 'p1' }); // same value, new source
    await s.set(theme, 'app', 'dark');
    off();
    await s.set(a4, 'app', 442);
    expect(seen).toEqual([
      [440, 'default'],
      [441, 'app'],
      [441, 'preset'],
    ]);
  });

  it('does not fire for an equal structured value', async () => {
    const s = createSettingsEngine();
    const list = s.register<string[]>({
      id: 'core.list',
      type: 'json',
      default: [],
      levels: ['app'],
      labelKey: 'core.settings.list',
    });
    const fn = vi.fn();
    s.subscribe(list, {}, fn);
    await s.set(list, 'app', ['a']);
    await s.set(list, 'app', ['a']);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});

describe('entries', () => {
  it('returns copies filtered by scope', async () => {
    const s = engine();
    await s.set(a4, 'tool', 443, P1_TUNER);
    await s.set(a4, 'tool', 443, ALL_TUNER);
    const [e] = s.entries({ preset: 'p1' });
    expect(e).toEqual({ id: 'core.a4', level: 'tool', scope: P1_TUNER, value: 443 });
    if (e) e.scope.tool = 'changed';
    expect(s.entries({ preset: 'p1' })[0]?.scope.tool).toBe('tuner');
  });
});

describe('persistence', () => {
  it('writes through the storage layer and reloads the same values', async () => {
    const deps = { indexedDB: new IDBFactory() };
    const s1 = await openSettings(await openStorage(deps));
    s1.register(a4);
    await s1.set(a4, 'app', 441);
    await s1.set(a4, 'tool', 443, P1_TUNER);
    await s1.set(a4, 'piece', 444, { piece: 'pc1' });

    const s2 = await openSettings(await openStorage(deps));
    s2.register(a4);
    expect(s2.get(a4, P1_TUNER)).toBe(443);
    expect(s2.get(a4, ALL_TUNER)).toBe(441);
    expect(s2.get(a4, { piece: 'pc1' })).toBe(444);

    await s2.setForAll(a4, 'app', 442);
    const s3 = await openSettings(await openStorage(deps));
    s3.register(a4);
    expect(s3.entries({ id: 'core.a4' }).map((e) => [e.level, e.value])).toEqual(
      expect.arrayContaining([
        ['app', 442],
        ['piece', 444],
      ]),
    );
    expect(s3.entries()).toHaveLength(2);
  });

  it('stores piece values with their pieceId', async () => {
    const st = createStubStorage();
    const s = await openSettings(st);
    s.register(a4);
    await s.set(a4, 'piece', 444, { piece: 'pc1' });
    expect((await st.list('settings', { pieceId: 'pc1' })).length).toBe(1);
  });

  it('set for all is one atomic write', async () => {
    const calls: (readonly StorageOp[])[] = [];
    const s = createSettingsEngine({ persist: async (ops) => void calls.push(ops) });
    s.register(a4);
    await s.set(a4, 'tool', 443, P1_TUNER);
    await s.set(a4, 'preset', 442, { preset: 'p1' });
    calls.length = 0;
    await s.setForAll(a4, 'app', 441);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.map((o) => o.op)).toEqual(['delete', 'delete', 'put']);
  });

  it('shows a value at once and persists writes in call order', async () => {
    const order: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => (release = r));
    const s = createSettingsEngine({
      persist: async (ops) => {
        const op = ops[0];
        if (op?.op === 'put' && (op.item as ReturnType<typeof toStored>).entry.value === 441) {
          await gate;
        }
        order.push(JSON.stringify(ops.map((o) => (o.op === 'put' ? o.item.id : o.id))));
      },
    });
    s.register(a4);
    const first = s.set(a4, 'app', 441);
    expect(s.get(a4)).toBe(441);
    const second = s.set(a4, 'tool', 443, ALL_TUNER);
    release();
    await Promise.all([first, second]);
    expect(order).toEqual([
      JSON.stringify([entryKey({ id: 'core.a4', level: 'app', scope: {} })]),
      JSON.stringify([entryKey({ id: 'core.a4', level: 'tool', scope: ALL_TUNER })]),
    ]);
  });

  it('rejects when storage fails, and later writes still go through', async () => {
    let fail = true;
    const persist = vi.fn(async () => {
      if (fail) throw new Error('quota');
    });
    const s = createSettingsEngine({ persist });
    s.register(a4);
    await expect(s.set(a4, 'app', 441)).rejects.toThrow('quota');
    fail = false;
    await expect(s.set(a4, 'app', 442)).resolves.toBeUndefined();
    expect(persist).toHaveBeenCalledTimes(2);
  });

  it('clearing a level that is not set writes nothing', async () => {
    const persist = vi.fn(async () => undefined);
    const s = createSettingsEngine({ persist });
    s.register(a4);
    await s.clear(a4, 'tool', ALL_TUNER);
    await s.clear(a4, 'preset'); // scope missing: no-op
    expect(persist).not.toHaveBeenCalled();
  });

  it('skips malformed stored items', async () => {
    const st = createStubStorage();
    const good = toStored({ id: 'core.a4', level: 'app', scope: {}, value: 441 });
    await st.put('settings', good);
    await st.put('settings', { id: 'x', entry: { id: 'core.a4', level: 'nope' } } as never);
    await st.put('settings', { id: 'y' });
    await st.put('settings', { ...good, id: 'wrong-key' });
    await st.put('settings', {
      id: 'z',
      entry: { id: 'core.a4', level: 'tool', scope: {}, value: 1 },
    } as never);
    const s = await openSettings(st);
    s.register(a4);
    expect(s.entries()).toHaveLength(1);
    expect(s.get(a4)).toBe(441);
  });

  it('falls back to memory-only settings when storage cannot be opened', async () => {
    const onFallback = vi.fn();
    const s = await openAppSettings(() => Promise.reject(new Error('blocked')), onFallback);
    expect(onFallback).toHaveBeenCalledOnce();
    s.register(a4);
    await expect(s.set(a4, 'app', 441)).resolves.toBeUndefined();
    expect(s.get(a4)).toBe(441);
  });

  it('opens persisted settings when storage is available', async () => {
    const st = createStubStorage();
    await st.put('settings', toStored({ id: 'core.a4', level: 'app', scope: {}, value: 441 }));
    const s = await openAppSettings(async () => st);
    s.register(a4);
    expect(s.get(a4)).toBe(441);
  });
});

describe('stored values are plain copies', () => {
  const list: SettingDef<string[]> = {
    id: 'core.list',
    type: 'json',
    default: [],
    levels: ['app'],
    labelKey: 'core.list',
  };

  it('copies a reactive-proxy value, so it can be stored and does not change later', async () => {
    const ops: StorageOp[] = [];
    const s = createSettingsEngine({ persist: async (o) => void ops.push(...o) });
    s.register(list);
    const live = ['fr'];
    // Like a Svelte `$state` array: structuredClone (IndexedDB) refuses a Proxy.
    const proxy = new Proxy(live, {});
    expect(() => structuredClone(proxy)).toThrow();
    await s.set(list, 'app', proxy);
    live.push('es');
    expect(s.get(list)).toEqual(['fr']);
    expect(() => structuredClone(ops)).not.toThrow();
    expect(() => structuredClone(s.entries())).not.toThrow();
  });

  it('reload replaces everything in memory, tells watchers and writes nothing', async () => {
    const ops: StorageOp[] = [];
    const s = createSettingsEngine({ persist: async (o) => void ops.push(...o) });
    s.register(a4);
    await s.set(a4, 'app', 441);
    ops.length = 0;
    const seen: number[] = [];
    s.subscribe(a4, {}, (v) => seen.push(v));
    s.reload([
      { id: 'core.a4', level: 'app', scope: {}, value: 450 },
      { id: 'core.a4', level: 'piece', scope: {}, value: 1 } as never,
      { nonsense: true } as never,
    ]);
    expect(s.get(a4)).toBe(450);
    expect(s.entries()).toHaveLength(1);
    expect(seen).toEqual([441, 450]);
    expect(ops).toEqual([]);
    s.reload([]);
    expect(s.get(a4)).toBe(440);
  });
});

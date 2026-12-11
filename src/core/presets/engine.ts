import type { SettingEntry, SettingsApi } from '../settings';
import type { StorageApi } from '../storage';
import type { Preset, PresetsApi, PresetSource } from './types';

/**
 * Presets (SPEC §6). The list is cached in memory (sync reads); every write is also stored in
 * the `presets` store through `storage`. Cascade values of a preset are copied or removed through
 * the settings engine, which persists them.
 */

export interface PresetsOptions {
  settings: SettingsApi;
  /** Where presets are stored; omitted = memory only. */
  storage?: StorageApi | undefined;
  /** Presets already stored (loaded by `openPresets`). */
  presets?: readonly Preset[];
  /** New id; default: random UUID. */
  newId?: () => string;
}

const copy = (p: Preset): Preset => ({ ...p, toolIds: [...p.toolIds] });

export function isPreset(v: unknown): v is Preset {
  if (v === null || typeof v !== 'object') return false;
  const p = v as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.name === 'string' &&
    typeof p.order === 'number' &&
    Array.isArray(p.toolIds) &&
    p.toolIds.every((t) => typeof t === 'string')
  );
}

/**
 * Shared music values (Notes and tuning) a memory records from the whole app and restores there
 * (SPEC §13 D31). Stored as the preset's preset-level values.
 */
export const MEMORY_APP_SETTINGS: readonly string[] = [
  'core.music.a4',
  'core.music.transposition',
  'core.music.noteNaming',
  'core.music.temperament',
];

/** Hands-free switches stay out of memories (D31): they belong to the device, not the music. */
const inMemory = (id: string) => !id.startsWith('core.handsfree.');

const cleanName = (name: string) => {
  const n = name.trim();
  if (n === '') throw new Error('Preset name is empty');
  return n;
};

export function createPresets(options: PresetsOptions): PresetsApi {
  const { settings, storage } = options;
  const newId = options.newId ?? (() => crypto.randomUUID());
  let items: Preset[] = [...(options.presets ?? [])].map(copy).sort((a, b) => a.order - b.order);
  const listeners = new Set<(presets: Preset[]) => void>();
  const snapshot = () => items.map(copy);
  const emit = () => listeners.forEach((l) => l(snapshot()));

  // Orders are kept dense (0..n-1) after every change; returns the records that changed.
  const renumber = (): Preset[] => {
    const changed: Preset[] = [];
    items.forEach((p, i) => {
      if (p.order !== i) {
        p.order = i;
        changed.push(p);
      }
    });
    return changed;
  };
  const store = async (puts: readonly Preset[], deletes: readonly string[] = []) => {
    emit();
    if (!storage) return;
    await storage.bulk([
      ...puts.map((item) => ({ op: 'put' as const, store: 'presets' as const, item: copy(item) })),
      ...deletes.map((id) => ({ op: 'delete' as const, store: 'presets' as const, id })),
    ]);
  };
  const find = (id: string) => {
    const p = items.find((x) => x.id === id);
    if (!p) throw new Error(`Unknown preset: ${id}`);
    return p;
  };

  /** Entries of `source` for `toolIds` to copy into preset `target`. */
  const entriesOf = (source: PresetSource, toolIds: readonly string[]): SettingEntry[] => {
    const fromAll = source.kind === 'all';
    const own = settings.entries().filter((e) => {
      if (!inMemory(e.id)) return false;
      if (e.level === 'preset') return !fromAll && e.scope.preset === source.id;
      if (e.level !== 'tool' || e.scope.tool === undefined) return false;
      if (!toolIds.includes(e.scope.tool)) return false;
      return fromAll ? e.scope.preset === undefined : e.scope.preset === source.id;
    });
    if (!fromAll) return own;
    // From the whole app: the Notes and tuning values in use, default or not.
    const music: SettingEntry[] = [];
    for (const id of MEMORY_APP_SETTINGS) {
      const def = settings.getDef(id);
      if (def?.levels.includes('preset')) {
        music.push({ id, level: 'preset', scope: {}, value: settings.get(def) });
      }
    }
    return [...own, ...music];
  };
  const clearAll = async (entries: readonly SettingEntry[]) => {
    for (const e of entries) {
      try {
        await settings.clear(e.id, e.level, e.scope);
      } catch {
        // Setting no longer registered: its stored value stays, unreachable.
      }
    }
  };
  const copyEntries = async (entries: readonly SettingEntry[], target: string) => {
    for (const e of entries) {
      const scope = { ...e.scope, preset: target };
      try {
        await settings.set(e.id, e.level, e.value, scope);
      } catch {
        // A stored value whose setting is no longer registered or valid is not carried over.
      }
    }
  };

  const insert = async (preset: Preset, at: number, entries: readonly SettingEntry[]) => {
    items.splice(at, 0, preset);
    const changed = renumber();
    if (!changed.includes(preset)) changed.push(preset);
    await store(changed);
    await copyEntries(entries, preset.id);
    return copy(preset);
  };

  return {
    list: snapshot,
    get: (id) => {
      const p = items.find((x) => x.id === id);
      return p && copy(p);
    },
    saveAs: async ({ name, toolIds, source }) => {
      const n = cleanName(name);
      if (toolIds.length === 0) throw new Error('A preset needs at least one tool');
      if (source.kind === 'preset') find(source.id);
      const preset: Preset = { id: newId(), name: n, toolIds: [...new Set(toolIds)], order: 0 };
      return insert(preset, items.length, entriesOf(source, preset.toolIds));
    },
    importPreset: async ({ name, toolIds, entries }) => {
      const n = cleanName(name);
      if (toolIds.length === 0) throw new Error('A preset needs at least one tool');
      const preset: Preset = { id: newId(), name: n, toolIds: [...new Set(toolIds)], order: 0 };
      return insert(preset, items.length, entries);
    },
    rename: async (id, name) => {
      const p = find(id);
      p.name = cleanName(name);
      await store([p]);
    },
    duplicate: async (id, name) => {
      const src = find(id);
      const preset: Preset = {
        id: newId(),
        name: cleanName(name),
        toolIds: [...src.toolIds],
        order: 0,
      };
      return insert(preset, items.indexOf(src) + 1, entriesOf({ kind: 'preset', id }, src.toolIds));
    },
    remove: async (id) => {
      const p = find(id);
      items = items.filter((x) => x !== p);
      const changed = renumber();
      // Wait for the record, then clear the cascade values scoped to it.
      await store(changed, [id]);
      await clearAll(settings.entries({ preset: id }));
    },
    recall: async (id) => {
      const p = find(id);
      const own = settings.entries({ preset: id });
      // The memory replaces the tools' current values (hands-free switches stay).
      await clearAll(
        settings
          .entries({ level: 'tool' })
          .filter(
            (e) =>
              e.scope.preset === undefined &&
              e.scope.tool !== undefined &&
              p.toolIds.includes(e.scope.tool) &&
              inMemory(e.id),
          ),
      );
      for (const e of own) {
        const app = e.level === 'preset';
        if (app && !MEMORY_APP_SETTINGS.includes(e.id)) continue;
        try {
          if (app) await settings.set(e.id, 'app', e.value);
          else if (e.level === 'tool' && inMemory(e.id)) {
            await settings.set(e.id, 'tool', e.value, { tool: e.scope.tool as string });
          }
        } catch {
          // A value that no longer fits its setting is skipped.
        }
      }
    },
    update: async (id) => {
      const p = find(id);
      await clearAll(settings.entries({ preset: id }));
      await copyEntries(entriesOf({ kind: 'all' }, p.toolIds), id);
    },
    move: async (id, index) => {
      const p = find(id);
      const to = Math.max(0, Math.min(items.length - 1, Math.trunc(index)));
      if (items.indexOf(p) === to) return;
      items = items.filter((x) => x !== p);
      items.splice(to, 0, p);
      await store(renumber());
    },
    reload: (presets) => {
      items = presets
        .filter(isPreset)
        .map(copy)
        .sort((a, b) => a.order - b.order);
      emit();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      listener(snapshot());
      return () => void listeners.delete(listener);
    },
  };
}

/** Load stored presets and return an API that persists every change to `storage`. */
export async function openPresets(storage: StorageApi, settings: SettingsApi): Promise<PresetsApi> {
  const stored = await storage.list('presets');
  return createPresets({ settings, storage, presets: stored.filter(isPreset) });
}

/** Presets for the app: persisted through `open()`, or memory only if storage cannot be opened. */
export async function openAppPresets(
  open: () => Promise<StorageApi>,
  settings: SettingsApi,
  onFallback: (error: unknown) => void = () => undefined,
): Promise<PresetsApi> {
  try {
    return await openPresets(await open(), settings);
  } catch (error) {
    onFallback(error);
    return createPresets({ settings });
  }
}

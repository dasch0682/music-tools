import type { StorageApi, StorageOp, StoredItem } from '../storage';
import {
  SETTING_LEVELS,
  type SettingDef,
  type SettingEntry,
  type SettingLevel,
  type SettingRef,
  type SettingScope,
  type SettingsApi,
  type SettingValue,
} from './types';

/**
 * Settings cascade engine (SPEC §5, §13 D3). Values live in an in-memory cache so `get` is
 * sync; every write is mirrored to the storage layer (`settings` store) when one is given.
 */

/** How one entry is kept in the `settings` store. `pieceId` feeds the store's piece index. */
export interface StoredSetting extends StoredItem {
  entry: SettingEntry;
}

/** Writes to persist, in order. Rejects if they could not be stored. */
export type PersistFn = (ops: readonly StorageOp[]) => Promise<void>;

export interface SettingsEngineOptions {
  /** Entries already stored (loaded by `openSettings`). */
  entries?: readonly SettingEntry[];
  /** Where writes go; omitted = memory only (nothing persisted). */
  persist?: PersistFn;
}

/** The scope fields that identify a level's slot, or undefined if the scope lacks them. */
export function slotScope(level: SettingLevel, s: SettingScope): SettingScope | undefined {
  switch (level) {
    case 'app':
      return {};
    case 'preset':
      return s.preset === undefined ? undefined : { preset: s.preset };
    case 'tool':
      if (s.tool === undefined) return undefined;
      // No preset = "All tools": its own per-tool memory, no preset layer (SPEC §5).
      return s.preset === undefined ? { tool: s.tool } : { preset: s.preset, tool: s.tool };
    case 'piece':
      return s.piece === undefined ? undefined : { piece: s.piece };
  }
}

/** Stable storage key of one entry (setting id + level + slot). */
export function entryKey(e: Pick<SettingEntry, 'id' | 'level' | 'scope'>): string {
  return JSON.stringify([
    e.id,
    e.level,
    e.scope.preset ?? null,
    e.scope.tool ?? null,
    e.scope.piece ?? null,
  ]);
}

const sameValue = (a: SettingValue, b: SettingValue) =>
  a === b || JSON.stringify(a) === JSON.stringify(b);

function isJsonValue(v: unknown): v is SettingValue {
  if (typeof v === 'boolean' || typeof v === 'string') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) return v.every(isJsonValue);
  if (v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.values(v).every(isJsonValue);
  }
  return false;
}

/** Whether `value` fits the definition (type, enum options, number range). */
export function isValidValue(def: SettingDef, value: unknown): value is SettingValue {
  const inOptions = () =>
    !def.options || def.options.some((o) => sameValue(o.value, value as SettingValue));
  switch (def.type) {
    case 'boolean':
      return typeof value === 'boolean';
    case 'number':
      return (
        typeof value === 'number' &&
        Number.isFinite(value) &&
        (def.min === undefined || value >= def.min) &&
        (def.max === undefined || value <= def.max) &&
        inOptions()
      );
    case 'string':
      return typeof value === 'string' && inOptions();
    case 'enum':
      return isJsonValue(value) && !!def.options && inOptions();
    case 'json':
      return isJsonValue(value);
  }
}

export function isEntry(v: unknown): v is SettingEntry {
  if (v === null || typeof v !== 'object') return false;
  const e = v as Record<string, unknown>;
  const scope = e.scope as Record<string, unknown> | null;
  return (
    typeof e.id === 'string' &&
    (SETTING_LEVELS as readonly unknown[]).includes(e.level) &&
    scope !== null &&
    typeof scope === 'object' &&
    ['preset', 'tool', 'piece'].every(
      (k) => scope[k] === undefined || typeof scope[k] === 'string',
    ) &&
    isJsonValue(e.value)
  );
}

const copyEntry = (e: SettingEntry): SettingEntry => ({ ...e, scope: { ...e.scope } });

/**
 * A plain deep copy of a value. Values are JSON-like, and callers may hand over reactive proxies
 * (e.g. Svelte `$state` arrays) that IndexedDB cannot clone and that must not change later.
 */
const plain = (v: SettingValue): SettingValue => JSON.parse(JSON.stringify(v)) as SettingValue;

/** The storage item for an entry. */
export function toStored(e: SettingEntry): StoredSetting {
  return {
    id: entryKey(e),
    entry: copyEntry(e),
    ...(e.scope.piece !== undefined && { pieceId: e.scope.piece }),
  };
}

/**
 * The cascade engine. Writes are visible at once (sync cache + listeners); the returned promise
 * resolves when `persist` has stored them. Writes are persisted one after the other, in call order.
 */
export function createSettingsEngine(options: SettingsEngineOptions = {}): SettingsApi {
  const defs = new Map<string, SettingDef>();
  const cache = new Map<string, SettingEntry>();
  for (const e of options.entries ?? []) cache.set(entryKey(e), copyEntry(e));
  const watchers = new Set<() => void>();
  const persist = options.persist;
  let queue: Promise<void> = Promise.resolve();

  const idOf = (ref: SettingRef) => (typeof ref === 'string' ? ref : ref.id);
  const def = (ref: SettingRef) => {
    const d = defs.get(idOf(ref));
    if (!d) throw new Error(`Unknown setting: ${idOf(ref)}`);
    return d;
  };
  const checked = (ref: SettingRef, level: SettingLevel, scope: SettingScope, value: unknown) => {
    const d = def(ref);
    if (!d.levels.includes(level)) throw new Error(`${d.id} cannot be set at ${level}`);
    const slot = slotScope(level, scope);
    if (!slot) throw new Error(`Scope missing for level ${level}`);
    if (!isValidValue(d, value)) throw new Error(`Invalid value for ${d.id}`);
    return { id: d.id, slot };
  };

  const commit = (ops: StorageOp[]): Promise<void> => {
    watchers.forEach((w) => w());
    if (!persist || ops.length === 0) return Promise.resolve();
    const run = queue.then(() => persist(ops));
    queue = run.catch(() => undefined);
    return run;
  };
  const put = (entry: SettingEntry): StorageOp => {
    entry = { ...entry, value: plain(entry.value) };
    cache.set(entryKey(entry), entry);
    return { op: 'put', store: 'settings', item: toStored(entry) };
  };
  const del = (key: string): StorageOp => {
    cache.delete(key);
    return { op: 'delete', store: 'settings', id: key };
  };

  const resolve = (ref: SettingRef, scope: SettingScope) => {
    const d = def(ref);
    for (const level of [...SETTING_LEVELS].reverse()) {
      if (!d.levels.includes(level)) continue;
      const slot = slotScope(level, scope);
      const hit = slot && cache.get(entryKey({ id: d.id, level, scope: slot }));
      // A stored value that no longer fits its definition is ignored.
      if (hit && isValidValue(d, hit.value)) return { value: hit.value, source: level };
    }
    return { value: d.default as SettingValue, source: 'default' as const };
  };

  return {
    register: (d) => {
      if (defs.has(d.id)) throw new Error(`Setting already registered: ${d.id}`);
      if (d.levels.length === 0) throw new Error(`${d.id} declares no level`);
      if (!isValidValue(d as SettingDef, d.default)) throw new Error(`Invalid default for ${d.id}`);
      defs.set(d.id, d as SettingDef);
      return d;
    },
    getDef: (id) => defs.get(id),
    listDefs: () => [...defs.values()],
    get: <T extends SettingValue>(ref: SettingRef<T>, scope: SettingScope = {}) =>
      resolve(ref, scope).value as T,
    source: (ref, scope = {}) => resolve(ref, scope).source,
    set: (ref, level, value, scope = {}) => {
      const { id, slot } = checked(ref, level, scope, value);
      return commit([put({ id, level, scope: slot, value })]);
    },
    setForAll: (ref, level, value, scope = {}) => {
      const { id, slot } = checked(ref, level, scope, value);
      const lower = SETTING_LEVELS.slice(SETTING_LEVELS.indexOf(level) + 1);
      const ops: StorageOp[] = [];
      for (const [key, e] of cache) {
        if (e.id !== id || !lower.includes(e.level)) continue;
        // Piece values are never cleared by "set for all" (SPEC §13 D3).
        if (e.level === 'piece') continue;
        // App clears every preset and tool value; a preset clears only its own tools.
        if (level === 'preset' && e.scope.preset !== slot.preset) continue;
        ops.push(del(key));
      }
      ops.push(put({ id, level, scope: slot, value }));
      return commit(ops);
    },
    clear: (ref, level, scope = {}) => {
      const id = def(ref).id;
      const slot = slotScope(level, scope);
      const key = slot && entryKey({ id, level, scope: slot });
      return commit(key !== undefined && cache.has(key) ? [del(key)] : []);
    },
    entries: (filter = {}) =>
      [...cache.values()]
        .filter(
          (e) =>
            (filter.id === undefined || e.id === filter.id) &&
            (filter.level === undefined || e.level === filter.level) &&
            (filter.preset === undefined || e.scope.preset === filter.preset) &&
            (filter.tool === undefined || e.scope.tool === filter.tool) &&
            (filter.piece === undefined || e.scope.piece === filter.piece),
        )
        .map(copyEntry),
    reload: (entries) => {
      cache.clear();
      for (const e of entries) {
        const slot = slotScope(e.level, e.scope);
        if (isEntry(e) && slot)
          cache.set(entryKey({ ...e, scope: slot }), copyEntry({ ...e, scope: slot }));
      }
      watchers.forEach((w) => w());
    },
    subscribe: (ref, scope, listener) => {
      let last = resolve(ref, scope);
      listener(last.value as never, last.source);
      const watch = () => {
        const next = resolve(ref, scope);
        if (sameValue(next.value, last.value) && next.source === last.source) return;
        last = next;
        listener(next.value as never, next.source);
      };
      watchers.add(watch);
      return () => void watchers.delete(watch);
    },
  };
}

/** Load stored settings and return an engine that persists every write to `storage`. */
export async function openSettings(storage: StorageApi): Promise<SettingsApi> {
  const items = await storage.list<StoredSetting>('settings');
  // Skip malformed items, and items whose key does not match their entry.
  const entries = items.flatMap((item): SettingEntry[] => {
    if (!isEntry(item.entry)) return [];
    const slot = slotScope(item.entry.level, item.entry.scope);
    if (!slot) return [];
    const entry = { ...item.entry, scope: slot };
    return entryKey(entry) === item.id ? [entry] : [];
  });
  return createSettingsEngine({ entries, persist: (ops) => storage.bulk(ops) });
}

/**
 * Settings for the app: persisted through `open()` (the IndexedDB layer), or memory only when
 * storage cannot be opened (e.g. IndexedDB blocked); `onFallback` receives the error.
 */
export async function openAppSettings(
  open: () => Promise<StorageApi>,
  onFallback: (error: unknown) => void = () => undefined,
): Promise<SettingsApi> {
  try {
    return await openSettings(await open());
  } catch (error) {
    onFallback(error);
    return createSettingsEngine();
  }
}

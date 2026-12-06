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
 * In-memory STUB of the settings cascade. Lets later tickets build against `SettingsApi`.
 * T06 (#6) replaces it with the real engine (persisted through the storage layer).
 * Only the basic rules of SPEC §5 are modelled; nothing is persisted.
 */
export function createStubSettings(): SettingsApi {
  const defs = new Map<string, SettingDef>();
  const entries: SettingEntry[] = [];
  const watchers = new Set<() => void>();

  const idOf = (ref: SettingRef) => (typeof ref === 'string' ? ref : ref.id);
  const def = (ref: SettingRef) => {
    const d = defs.get(idOf(ref));
    if (!d) throw new Error(`Unknown setting: ${idOf(ref)}`);
    return d;
  };

  /** The scope fields that identify a level's slot, or undefined if the scope lacks them. */
  const slotScope = (level: SettingLevel, s: SettingScope): SettingScope | undefined => {
    switch (level) {
      case 'app':
        return {};
      case 'preset':
        return s.preset === undefined ? undefined : { preset: s.preset };
      case 'tool':
        if (s.tool === undefined) return undefined;
        return s.preset === undefined ? { tool: s.tool } : { preset: s.preset, tool: s.tool };
      case 'piece':
        return s.piece === undefined ? undefined : { piece: s.piece };
    }
  };
  const sameScope = (a: SettingScope, b: SettingScope) =>
    a.preset === b.preset && a.tool === b.tool && a.piece === b.piece;
  const find = (id: string, level: SettingLevel, scope: SettingScope) =>
    entries.findIndex((e) => e.id === id && e.level === level && sameScope(e.scope, scope));
  const remove = (keep: (e: SettingEntry) => boolean) => {
    const kept = entries.filter(keep);
    entries.splice(0, entries.length, ...kept);
  };
  const checked = (ref: SettingRef, level: SettingLevel, scope: SettingScope) => {
    const d = def(ref);
    if (!d.levels.includes(level)) throw new Error(`${d.id} cannot be set at ${level}`);
    const slot = slotScope(level, scope);
    if (!slot) throw new Error(`Scope missing for level ${level}`);
    return { id: d.id, slot };
  };
  const write = (id: string, level: SettingLevel, slot: SettingScope, value: SettingValue) => {
    const i = find(id, level, slot);
    const entry = { id, level, scope: slot, value };
    if (i >= 0) entries[i] = entry;
    else entries.push(entry);
  };
  const changed = () => {
    watchers.forEach((w) => w());
    return Promise.resolve();
  };

  const resolve = (ref: SettingRef, scope: SettingScope) => {
    const d = def(ref);
    for (const level of [...SETTING_LEVELS].reverse()) {
      if (!d.levels.includes(level)) continue;
      const slot = slotScope(level, scope);
      const hit = slot ? entries[find(d.id, level, slot)] : undefined;
      if (hit) return { value: hit.value, source: level };
    }
    return { value: d.default, source: 'default' as const };
  };

  return {
    register: (d) => {
      if (defs.has(d.id)) throw new Error(`Setting already registered: ${d.id}`);
      defs.set(d.id, d as SettingDef);
      return d;
    },
    getDef: (id) => defs.get(id),
    listDefs: () => [...defs.values()],
    get: <T extends SettingValue>(ref: SettingRef<T>, scope: SettingScope = {}) =>
      resolve(ref, scope).value as T,
    source: (ref, scope = {}) => resolve(ref, scope).source,
    set: (ref, level, value, scope = {}) => {
      const { id, slot } = checked(ref, level, scope);
      write(id, level, slot, value);
      return changed();
    },
    setForAll: (ref, level, value, scope = {}) => {
      const { id, slot } = checked(ref, level, scope);
      const lower = SETTING_LEVELS.slice(SETTING_LEVELS.indexOf(level) + 1);
      remove((e) => {
        if (e.id !== id || !lower.includes(e.level)) return true;
        // Pieces sit outside presets: cleared by any "set for all" above them (literal SPEC §5).
        if (e.level === 'piece') return false;
        // Tool values: app clears all; a preset clears only its own tools.
        return level === 'preset' && e.scope.preset !== slot.preset;
      });
      write(id, level, slot, value);
      return changed();
    },
    clear: (ref, level, scope = {}) => {
      const id = def(ref).id;
      const slot = slotScope(level, scope);
      if (slot) remove((e) => !(e.id === id && e.level === level && sameScope(e.scope, slot)));
      return changed();
    },
    entries: (filter = {}) =>
      entries.filter(
        (e) =>
          (filter.id === undefined || e.id === filter.id) &&
          (filter.level === undefined || e.level === filter.level) &&
          (filter.preset === undefined || e.scope.preset === filter.preset) &&
          (filter.tool === undefined || e.scope.tool === filter.tool) &&
          (filter.piece === undefined || e.scope.piece === filter.piece),
      ),
    subscribe: (ref, scope, listener) => {
      let last = resolve(ref, scope);
      listener(last.value as never, last.source);
      const watch = () => {
        const next = resolve(ref, scope);
        if (next.value === last.value && next.source === last.source) return;
        last = next;
        listener(next.value as never, next.source);
      };
      watchers.add(watch);
      return () => void watchers.delete(watch);
    },
  };
}

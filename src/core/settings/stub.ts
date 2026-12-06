import {
  SETTING_LEVELS,
  type SettingDef,
  type SettingLevel,
  type SettingScope,
  type SettingsApi,
  type SettingValue,
} from './types';

/**
 * In-memory STUB of the settings cascade. Lets later tickets build against `SettingsApi`.
 * T06 (#6) replaces it with the real engine (persisted through the storage layer).
 * Only the basic rules of SPEC §5 are modelled.
 */
export function createStubSettings(): SettingsApi {
  const defs = new Map<string, SettingDef>();
  const values = new Map<string, SettingValue>();
  const listeners = new Map<string, Set<() => void>>();

  // Level key: `app` → '', `preset` → preset, `tool` → `<preset|*>/<tool>`, `piece` → piece.
  const keyFor = (level: SettingLevel, s: SettingScope): string | undefined => {
    switch (level) {
      case 'app':
        return '';
      case 'preset':
        return s.preset;
      case 'tool':
        return s.tool === undefined ? undefined : `${s.preset ?? '*'}/${s.tool}`;
      case 'piece':
        return s.piece;
    }
  };
  const slot = (id: string, level: SettingLevel, key: string) => `${id}|${level}|${key}`;
  const notify = (id: string) => listeners.get(id)?.forEach((l) => l());
  const def = (id: string) => {
    const d = defs.get(id);
    if (!d) throw new Error(`Unknown setting: ${id}`);
    return d;
  };

  const source: SettingsApi['source'] = (id, scope = {}) => {
    const d = def(id);
    for (const level of [...SETTING_LEVELS].reverse()) {
      if (!d.levels.includes(level)) continue;
      const key = keyFor(level, scope);
      if (key !== undefined && values.has(slot(id, level, key))) return level;
    }
    return 'default';
  };

  return {
    register: (d) => void defs.set(d.id, d),
    getDef: (id) => defs.get(id),
    listDefs: () => [...defs.values()],
    source,
    get: <T extends SettingValue>(id: string, scope: SettingScope = {}) => {
      const level = source(id, scope);
      if (level === 'default') return def(id).default as T;
      return values.get(slot(id, level, keyFor(level, scope) ?? '')) as T;
    },
    set: (id, level, value, scope = {}) => {
      if (!def(id).levels.includes(level)) throw new Error(`${id} cannot be set at ${level}`);
      const key = keyFor(level, scope);
      if (key === undefined) throw new Error(`Scope missing for level ${level}`);
      values.set(slot(id, level, key), value);
      notify(id);
    },
    setForAll: (id, level, value, scope = {}) => {
      if (!def(id).levels.includes(level)) throw new Error(`${id} cannot be set at ${level}`);
      const key = keyFor(level, scope);
      if (key === undefined) throw new Error(`Scope missing for level ${level}`);
      const lower = SETTING_LEVELS.slice(SETTING_LEVELS.indexOf(level) + 1) as SettingLevel[];
      for (const k of [...values.keys()]) {
        const [kid, klevel] = k.split('|');
        if (kid === id && lower.includes(klevel as SettingLevel)) values.delete(k);
      }
      values.set(slot(id, level, key), value);
      notify(id);
    },
    clear: (id, level, scope = {}) => {
      const key = keyFor(level, scope);
      if (key !== undefined) values.delete(slot(id, level, key));
      notify(id);
    },
    subscribe: (id, listener) => {
      const set = listeners.get(id) ?? new Set();
      set.add(listener);
      listeners.set(id, set);
      return () => void set.delete(listener);
    },
  };
}

/**
 * Settings registry + cascade API. Engine: `engine.ts` (T06, #6), persisted through the storage
 * layer. Rules: docs/SPEC.md §5. Levels are ordered from least to most specific.
 */
export const SETTING_LEVELS = ['app', 'preset', 'tool', 'piece'] as const;
export type SettingLevel = (typeof SETTING_LEVELS)[number];

/**
 * JSON-like value. Structured values are needed for e.g. accent per beat (T18) or
 * key / pedal mappings per tool (T14). Treat values as immutable.
 */
export type SettingValue =
  boolean | number | string | readonly SettingValue[] | { readonly [key: string]: SettingValue };

export type SettingType = 'boolean' | 'number' | 'string' | 'enum' | 'json';

/** One registry entry. Declared once by the owning tool or core area (`<area>.<name>`). */
export interface SettingDef<T extends SettingValue = SettingValue> {
  /** `<tool-or-area>.<name>`, e.g. `core.theme`, `tuner.a4`. */
  id: string;
  type: SettingType;
  default: T;
  /** Levels at which this setting may be set. `app` should normally be included. */
  levels: readonly SettingLevel[];
  /** i18n key of the label (e.g. `core.settings.theme`). */
  labelKey: string;
  /** Optional i18n key of a short hint shown under the row in the generic settings UI (T40). */
  hintKey?: string;
  /** Optional i18n key of the unit shown next to a number field, e.g. `settings.unit.hz` (T40). */
  unitKey?: string;
  /** Allowed values when `type` is `enum`, with their i18n labels (for the generic settings UI). */
  options?: readonly { value: T; labelKey: string }[];
  /** Range for `number` settings (generic settings UI and validation). */
  min?: number;
  max?: number;
  step?: number;
  /**
   * Not listed in the generic detailed settings UI (internal state, or a setting edited only by
   * its own control). A `json` or free-text setting is listed only when the UI is given a picker
   * for it (SPEC §13 D6, D16: enabled languages with the default marked, default preset).
   */
  hidden?: boolean;
}

/** A setting given by its definition (typed) or by id (untyped). */
export type SettingRef<T extends SettingValue = SettingValue> = SettingDef<T> | string;

/**
 * Where a value is read or written.
 * - `preset` omitted = "All tools" (no preset layer: app, then the tool's remembered values).
 * - `tool` is needed for the `tool` level. Tool values are kept per preset; "All tools" has
 *   its own per-tool memory.
 * - `piece` is for the later Pieces feature (L06).
 */
export interface SettingScope {
  preset?: string;
  tool?: string;
  piece?: string;
}

/** One value stored at one level (used by presets, sharing, the settings file and history: T07, T08, T27). */
export interface SettingEntry {
  id: string;
  level: SettingLevel;
  /** Only the scope fields that identify this level's slot. */
  scope: SettingScope;
  value: SettingValue;
}

export type Unsubscribe = () => void;

export type SettingListener<T extends SettingValue> = (
  value: T,
  source: SettingLevel | 'default',
) => void;

export interface SettingsApi {
  /**
   * Register a definition; returns it so it can be used as a typed `SettingRef`. Throws on a
   * duplicate id, no levels, or a default that does not fit the definition.
   */
  register<T extends SettingValue>(def: SettingDef<T>): SettingDef<T>;
  getDef(id: string): SettingDef | undefined;
  listDefs(): SettingDef[];
  /**
   * Most specific level that is set, else the default. Sync (reads an in-memory cache).
   * A stored value that no longer fits the definition is skipped.
   */
  get<T extends SettingValue>(ref: SettingRef<T>, scope?: SettingScope): T;
  /** Level at which the current value comes from, or `default`. */
  source(ref: SettingRef, scope?: SettingScope): SettingLevel | 'default';
  /**
   * Set the value at one level. Throws if the level is not allowed, the scope lacks the
   * level's key, or the value does not fit the definition (type, enum options, min/max).
   * The new value is visible at once; the promise resolves when persisted.
   */
  set<T extends SettingValue>(
    ref: SettingRef<T>,
    level: SettingLevel,
    value: T,
    scope?: SettingScope,
  ): Promise<void>;
  /**
   * "Set for all": set at `level` and clear the setting at the levels below it, inside the
   * given scope (app clears all presets and tools; a preset clears its own tools).
   * Piece values are never cleared (SPEC §13 D3).
   */
  setForAll<T extends SettingValue>(
    ref: SettingRef<T>,
    level: SettingLevel,
    value: T,
    scope?: SettingScope,
  ): Promise<void>;
  /** Remove the value at one level (falls back to a less specific level). */
  clear(ref: SettingRef, level: SettingLevel, scope?: SettingScope): Promise<void>;
  /** Stored values, optionally filtered (e.g. `{ preset: 'p1' }` = everything of preset p1). */
  entries(filter?: { id?: string; level?: SettingLevel } & SettingScope): SettingEntry[];
  /**
   * Replace every stored value in memory with `entries` (nothing is written: the caller has
   * already stored them, e.g. the settings history going back, T27). Entries that do not fit a
   * registered setting are ignored when read, like stored ones. Watchers are told.
   */
  reload(entries: readonly SettingEntry[]): void;
  /**
   * Watch the resolved value for one scope. Called at once with the current value, then
   * whenever the value or its source changes (Svelte-store-like).
   */
  subscribe<T extends SettingValue>(
    ref: SettingRef<T>,
    scope: SettingScope,
    listener: SettingListener<T>,
  ): Unsubscribe;
}

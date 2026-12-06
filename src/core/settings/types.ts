/**
 * Settings registry + cascade API (contract only; real engine is T06, #6).
 * Rules: docs/SPEC.md §5. Levels are ordered from least to most specific.
 */
export const SETTING_LEVELS = ['app', 'preset', 'tool', 'piece'] as const;
export type SettingLevel = (typeof SETTING_LEVELS)[number];

export type SettingValue = boolean | number | string;

/** One registry entry. Declared once by the owning tool or core area (`<area>.<name>`). */
export interface SettingDef<T extends SettingValue = SettingValue> {
  /** `<tool-or-area>.<name>`, e.g. `core.theme`, `tuner.a4`. */
  id: string;
  type: 'boolean' | 'number' | 'string' | 'enum';
  default: T;
  /** Levels at which this setting may be set. `app` should normally be included. */
  levels: SettingLevel[];
  /** i18n key of the label (e.g. `core.settings.theme`). */
  labelKey: string;
  /** Allowed values when `type` is `enum`. */
  options?: T[];
}

/**
 * Where a value is read or written. Omit `preset` for "All tools" (no preset layer:
 * app, then the tool's remembered values). `tool` is needed for `tool` level;
 * `piece` is for the later Pieces feature.
 */
export interface SettingScope {
  preset?: string;
  tool?: string;
  piece?: string;
}

export type Unsubscribe = () => void;

export interface SettingsApi {
  register(def: SettingDef): void;
  getDef(id: string): SettingDef | undefined;
  listDefs(): SettingDef[];
  /** Most specific level that is set, else the default. */
  get<T extends SettingValue = SettingValue>(id: string, scope?: SettingScope): T;
  /** Level at which the current value comes from, or `default`. */
  source(id: string, scope?: SettingScope): SettingLevel | 'default';
  /** Set the value at one level. Throws if the level is not allowed for this setting. */
  set(id: string, level: SettingLevel, value: SettingValue, scope?: SettingScope): void;
  /** "Set for all": set at `level` and clear the setting at every level below it, everywhere. */
  setForAll(id: string, level: SettingLevel, value: SettingValue, scope?: SettingScope): void;
  /** Remove the value at one level (falls back to a less specific level). */
  clear(id: string, level: SettingLevel, scope?: SettingScope): void;
  /** Called after any change that may affect `id` (not only for this scope). */
  subscribe(id: string, listener: () => void): Unsubscribe;
}

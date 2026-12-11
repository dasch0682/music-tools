import type { SettingEntry } from '../settings';
import type { StoredItem } from '../storage';

/**
 * A preset: name + selected tools + modes + recorded settings (SPEC §6).
 * Only the record (name, tools, order) lives in the `presets` store. Its modes and settings are
 * cascade entries scoped to the preset (`preset` level, and `tool` level with `preset` set), so
 * the cascade engine (T06) resolves them. Modes are the tool-level `core.toolMode` entries.
 */
export interface Preset extends StoredItem {
  id: string;
  name: string;
  /** Tool ids, in tab order. */
  toolIds: string[];
  /** Position in the preset list; lower first. */
  order: number;
}

/** What "Save as preset" copies from: "All tools" or an existing preset. */
export type PresetSource = { kind: 'all' } | { kind: 'preset'; id: string };

export interface PresetsApi {
  /** In list order. Sync (in-memory cache). Returns copies. */
  list(): Preset[];
  get(id: string): Preset | undefined;
  /**
   * Save the current configuration as a new preset: copies the modes and the tool values (and,
   * from a preset, the preset-level values) of `toolIds` from `source`. Throws on an empty name
   * or no tools. Resolves with the new preset.
   */
  saveAs(input: {
    name: string;
    toolIds: readonly string[];
    source: PresetSource;
  }): Promise<Preset>;
  /**
   * Add a preset from outside (shared link or file, T08) with the given values. Each entry's
   * scope has no `preset` (it is set to the new preset); entries that do not fit the registered
   * settings are skipped. Throws on an empty name or no tools. Resolves with the new preset.
   */
  importPreset(input: {
    name: string;
    toolIds: readonly string[];
    entries: readonly SettingEntry[];
  }): Promise<Preset>;
  /** Throws on an empty name or an unknown id. */
  rename(id: string, name: string): Promise<void>;
  /** Copy of the preset with all its settings, placed right after it. */
  duplicate(id: string, name: string): Promise<Preset>;
  /**
   * Load the memory (SPEC §13 D31): its tool values replace those of All tools for its tools
   * (hands-free switches stay), and its Notes and tuning values are set for the whole app.
   */
  recall(id: string): Promise<void>;
  /** Replace the memory's values with the current ones (as "Save as preset" from All tools). */
  update(id: string): Promise<void>;
  /** Removes the preset and every cascade value scoped to it. */
  remove(id: string): Promise<void>;
  /** Move to `index` in the list (clamped). */
  move(id: string, index: number): Promise<void>;
  /**
   * Replace the list in memory with `presets` (nothing is written: the caller has already
   * stored them, e.g. the settings history going back, T27). Listeners are told.
   */
  reload(presets: readonly Preset[]): void;
  /** Called at once and after every change. */
  subscribe(listener: (presets: Preset[]) => void): () => void;
}

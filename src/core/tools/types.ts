import type { Component } from 'svelte';
import type { AudioCoreApi } from '../audio/types';
import type { Translate } from '../i18n/translate';
import type { SettingDef, SettingScope, SettingsApi } from '../settings/types';
import type { DataId, StorageApi } from '../storage/types';

/**
 * Tool plug-in contract (real shell is T02, #2). Spec: docs/SPEC.md §2–3, §8.
 * A tool is one tab. It lives in `src/tools/<id>/` and exports one `ToolDefinition`.
 */
export type FeatureLevel = 'basic' | 'advanced';

/** A feature that can be hidden or shown through the cascade (T11). Advanced ones sit under "More"; Advanced settings panel controls are not features (D27). */
export interface ToolFeature {
  /** Local id; the cascade setting id is `<toolId>.feature.<id>` (see `features.ts`, T11). */
  id: string;
  labelKey: string;
  /** Optional i18n key of a short hint under the visibility switch in the settings (T40). */
  hintKey?: string;
  level: FeatureLevel;
}

/** Sub-mode inside a tool (e.g. Tuner → Listen / Play). The first one is the default. */
export interface ToolMode {
  id: string;
  labelKey: string;
}

/**
 * Something hands-free controls can trigger (T14): keyboard shortcut, foot pedal key, big
 * tap zone. Default keys are `KeyboardEvent.key` values (SPEC §8: space = play/stop,
 * arrows = tempo); users remap them per tool through the cascade.
 */
export interface ToolAction {
  /** Local id, e.g. `toggle`, `tempoUp`. `toggle` is what the big tap zone triggers. */
  id: string;
  labelKey: string;
  defaultKeys?: readonly string[];
}

/**
 * Feature visibility of a tool in the scope of its tab (T11). Basic features are shown directly,
 * advanced ones under "More"; any declared feature can be hidden through the cascade. Controls in
 * a tool's own Advanced settings panel (D21) are not features: they are always shown (D27).
 */
export interface ToolFeatures {
  /** Declared in `ToolDefinition.features` and not hidden. */
  isVisible(id: string): boolean;
  /** Visible features by level, in declaration order. */
  visibleBasic(): ToolFeature[];
  visibleAdvanced(): ToolFeature[];
  /** Called when any visibility changes (not at once); returns an unsubscribe function. */
  subscribe(fn: () => void): () => void;
}

/** What the shell gives a tool's root component. */
export interface ToolContext {
  toolId: string;
  /** Settings scope of this tab (current preset, or none in "All tools"; this tool). */
  scope: SettingScope;
  /** Current sub-mode id, or undefined if the tool has no modes. */
  mode: string | undefined;
  setMode(id: string): void;
  /** Which features to show; see `Feature` and `More` in `src/ui/features`, and `src/ui/advanced`. */
  features: ToolFeatures;
  /** Handle a hands-free action; returns an unregister function. */
  onAction(handler: (actionId: string) => void): () => void;
  /** UI strings in the current language (follows language changes when called). */
  t: Translate;
  /** Current UI language code (note names follow it by default, SPEC §4). */
  readonly language: string;
  /** Settings cascade, read and written with `scope`; undefined when the shell has none (tests). */
  settings: SettingsApi | undefined;
  /** Shared audio engine (T13); undefined when the shell has none (tests). */
  audio: AudioCoreApi | undefined;
  /**
   * Another tool's mini control strip to embed in this tab (T21, SPEC §9: click in Drone, drone
   * in Metronome). Undefined result when that tool has no strip; the property itself is absent
   * when the shell gives none (tests). Tools never import each other; they embed through this.
   */
  mini?: (toolId: string) => MiniStrip | undefined;
  /**
   * Data store for tools that record or import (T23 Recorder, T24 Looper). Items hold pointers
   * to data (SPEC §13 D9). Absent when the shell has no storage (tests, storage unavailable).
   */
  storage?: StorageApi | undefined;
  /**
   * Whether `openIn` can open that tool (it is registered and is not this one). Absent when the
   * shell gives no hand-off (tests).
   */
  canOpen?: (toolId: string) => boolean;
  /**
   * Open another tool's tab with a hand-off (T23: "Open in looper"): its tab in the current view
   * when it is there, otherwise in All tools. Returns false when that tool cannot be opened.
   * Tools never import each other; they hand data over by pointer through the shell.
   */
  openIn?: (toolId: string, handoff: ToolHandoff) => boolean;
  /**
   * Receive hand-offs sent to this tool with `openIn`: a pending one is delivered at once (and
   * only once), later ones as they come. Returns an unregister function.
   */
  onHandoff?: (handler: (handoff: ToolHandoff) => void) => () => void;
  // No wake-lock hook: the shell holds the screen wake lock while a tool tab is shown
  // (see src/core/wakelock).
}

/**
 * What one tool hands to another through the shell (`ToolContext.openIn`). Data goes by pointer
 * (its id), never as bytes (SPEC §13 D9); the receiving tool makes its own item point to it.
 */
export interface ToolHandoff {
  kind: 'data';
  /** Data id (a temporary id works too, D13). */
  id: DataId;
  /** A name to show for it (e.g. the take's name). */
  name?: string;
  mimeType?: string;
}

export interface ToolProps {
  ctx: ToolContext;
}

/** What a mini strip gets: its own tool's settings scope, inside the host tab (T21). */
export interface MiniContext {
  /** The strip's own tool (its settings are read and written with `scope`). */
  toolId: string;
  /** The tab it is shown in: the strip registers its stop callback with `audio.onStop(hostId, …)`. */
  hostId: string;
  /** Same preset as the host tab, the strip's own tool. */
  scope: SettingScope;
  t: Translate;
  readonly language: string;
  settings: SettingsApi | undefined;
  audio: AudioCoreApi | undefined;
}

export interface MiniProps {
  ctx: MiniContext;
  /**
   * Whether the host tab's main sound is playing. A strip switched on sounds while this is true,
   * so the host's main Play starts both and its Stop stops both.
   */
  hostPlaying: boolean;
}

/** A mini strip resolved for one host tab. */
export interface MiniStrip {
  component: Component<MiniProps>;
  ctx: MiniContext;
}

export interface ToolDefinition {
  /** Unique, lower-case, equals the folder name (`tuner`, `metronome`, …). */
  id: string;
  /** i18n key of the tool name. */
  nameKey: string;
  /** Icon component (inline SVG, `currentColor`), kept in the tool's folder. */
  icon: Component;
  features: readonly ToolFeature[];
  modes?: readonly ToolMode[];
  actions?: readonly ToolAction[];
  /** Settings the tool declares (ids start with `<id>.`). */
  settings: readonly SettingDef[];
  /** Root component of the tool's tab. */
  component: Component<ToolProps>;
  /** Compact control strip other tools can embed (T21); optional. */
  mini?: Component<MiniProps>;
}

export interface ToolRegistry {
  /** Throws on a duplicate id. */
  register(tool: ToolDefinition): void;
  get(id: string): ToolDefinition | undefined;
  /** In registration order ("All tools" order). */
  list(): ToolDefinition[];
}

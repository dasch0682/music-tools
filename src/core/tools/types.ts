import type { Component } from 'svelte';
import type { AudioCoreApi } from '../audio/types';
import type { Translate } from '../i18n/translate';
import type { SettingDef, SettingScope, SettingsApi } from '../settings/types';

/**
 * Tool plug-in contract (real shell is T02, #2). Spec: docs/SPEC.md §2–3, §8.
 * A tool is one tab. It lives in `src/tools/<id>/` and exports one `ToolDefinition`.
 */
export type FeatureLevel = 'basic' | 'advanced';

/** A feature that can be hidden or shown through the cascade (T11). Advanced ones sit under "More". */
export interface ToolFeature {
  /** Local id; the cascade setting id is `<toolId>.feature.<id>` (see `features.ts`, T11). */
  id: string;
  labelKey: string;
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
 * advanced ones under "More"; any feature can be hidden through the cascade.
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
  /** Which features to show; see the `Feature` and `More` components in `src/ui/features`. */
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
  // No wake-lock hook: the shell holds the screen wake lock while a tool tab is shown
  // (see src/core/wakelock).
}

export interface ToolProps {
  ctx: ToolContext;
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
}

export interface ToolRegistry {
  /** Throws on a duplicate id. */
  register(tool: ToolDefinition): void;
  get(id: string): ToolDefinition | undefined;
  /** In registration order ("All tools" order). */
  list(): ToolDefinition[];
}

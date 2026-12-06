import type { Component } from 'svelte';
import type { SettingDef, SettingScope } from '../settings/types';

/**
 * Tool plug-in contract (real shell is T02, #2). Spec: docs/SPEC.md §2–3, §8.
 * A tool is one tab. It lives in `src/tools/<id>/` and exports one `ToolDefinition`.
 */
export type FeatureLevel = 'basic' | 'advanced';

/** A feature that can be hidden or shown through the cascade (T11). Advanced ones sit under "More". */
export interface ToolFeature {
  /** Local id; the cascade setting id is `<toolId>.feature.<id>` (created by T11). */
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

/** What the shell gives a tool's root component. */
export interface ToolContext {
  toolId: string;
  /** Settings scope of this tab (current preset, or none in "All tools"; this tool). */
  scope: SettingScope;
  /** Current sub-mode id, or undefined if the tool has no modes. */
  mode: string | undefined;
  setMode(id: string): void;
  /** Handle a hands-free action; returns an unregister function. */
  onAction(handler: (actionId: string) => void): () => void;
  /**
   * Tell the shell the tool is active (playing / listening), so it can keep the screen
   * awake (Wake Lock, T14) when the cascade allows it.
   */
  setActive(active: boolean): void;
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

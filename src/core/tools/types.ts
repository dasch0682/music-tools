import type { Component } from 'svelte';
import type { SettingDef } from '../settings/types';

/**
 * Tool plug-in contract (real shell is T02, #2). Spec: docs/SPEC.md §2–3.
 * A tool is one tab. It lives in `src/tools/<id>/` and exports one `ToolDefinition`.
 */
export type FeatureLevel = 'basic' | 'advanced';

/** A feature that can be hidden or shown through the cascade. Advanced ones sit under "More". */
export interface ToolFeature {
  /** Local id; the cascade setting id is `<toolId>.feature.<id>`. */
  id: string;
  labelKey: string;
  level: FeatureLevel;
}

/** Sub-mode inside a tool (e.g. Tuner → Listen / Play). */
export interface ToolMode {
  id: string;
  labelKey: string;
}

export interface ToolDefinition {
  /** Unique, lower-case, equals the folder name (`tuner`, `metronome`, …). */
  id: string;
  /** i18n key of the tool name. */
  nameKey: string;
  /** Icon identifier; its set is decided in T02. */
  icon: string;
  features: ToolFeature[];
  modes?: ToolMode[];
  /** Settings the tool declares (ids start with `<id>.`). */
  settings: SettingDef[];
  /** Root component of the tool's tab. */
  component: Component;
}

export interface ToolRegistry {
  register(tool: ToolDefinition): void;
  get(id: string): ToolDefinition | undefined;
  /** In registration order. */
  list(): ToolDefinition[];
}

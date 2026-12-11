import type { SettingDef, SettingScope, SettingsApi, Unsubscribe } from '../settings/types';
import type { ToolDefinition, ToolFeature, ToolFeatures } from './types';

/** Cascade setting id of a feature's visibility: `<toolId>.feature.<featureId>` (SPEC §2, §5). */
export const featureSettingId = (toolId: string, featureId: string): string =>
  `${toolId}.feature.${featureId}`;

/**
 * Visibility setting of one feature: true = shown (default), false = hidden. It cascades like any
 * setting, so a feature can be hidden for the whole app, a preset, one tool, or in "All tools".
 * Controls in a tool's Advanced settings panel are not features and have no switch (D27).
 * Listed in the generic settings menu through the feature's own label key.
 */
export function featureSetting(tool: ToolDefinition, feature: ToolFeature): SettingDef<boolean> {
  return {
    id: featureSettingId(tool.id, feature.id),
    type: 'boolean',
    default: true,
    levels: ['app', 'preset', 'tool', 'piece'],
    labelKey: feature.labelKey,
    ...(feature.hintKey !== undefined && { hintKey: feature.hintKey }),
  };
}

/** Register the visibility settings of all features of a tool (ones already registered are kept). */
export function registerToolFeatures(settings: SettingsApi, tool: ToolDefinition): void {
  for (const feature of tool.features) {
    const def = featureSetting(tool, feature);
    if (!settings.getDef(def.id)) settings.register(def);
  }
}

/**
 * Feature visibility of one tool in one scope. Without a settings engine every feature is shown.
 * Unknown feature ids are not visible.
 */
export function createToolFeatures(
  settings: SettingsApi | undefined,
  tool: ToolDefinition,
  scope: SettingScope,
): ToolFeatures {
  const byId = new Map(tool.features.map((f) => [f.id, f]));
  const isVisible = (id: string): boolean => {
    const feature = byId.get(id);
    if (!feature) return false;
    const ref = featureSettingId(tool.id, id);
    return settings?.getDef(ref) ? settings.get<boolean>(ref, scope) : true;
  };
  const visible = (level: ToolFeature['level']) =>
    tool.features.filter((f) => f.level === level && isVisible(f.id));
  return {
    isVisible,
    visibleBasic: () => visible('basic'),
    visibleAdvanced: () => visible('advanced'),
    subscribe: (fn): Unsubscribe => {
      const offs: Unsubscribe[] = [];
      if (settings) {
        for (const f of tool.features) {
          const ref = featureSettingId(tool.id, f.id);
          if (!settings.getDef(ref)) continue;
          let first = true;
          offs.push(
            settings.subscribe<boolean>(ref, scope, () => {
              if (first) first = false;
              else fn();
            }),
          );
        }
      }
      return () => offs.forEach((off) => off());
    },
  };
}

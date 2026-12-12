import { isValidValue, type SettingDef, type SettingsApi } from '../../core/settings';
import type { SettingsTarget } from './select';

/**
 * Where a row's value falls back to when its own value at the drawer's scope is cleared
 * (SPEC §5, T39): the next less specific level that holds a valid value, else the default.
 */
export interface Fallback {
  value: unknown;
  source: 'app' | 'default';
}

export function fallbackOf(
  settings: SettingsApi,
  def: SettingDef,
  target: SettingsTarget,
): Fallback {
  const entries = settings.entries({ id: def.id }).filter((e) => isValidValue(def, e.value));
  if (target.kind !== 'app') {
    const app = entries.find((e) => e.level === 'app');
    if (app) return { value: app.value, source: 'app' };
  }
  return { value: def.default, source: 'default' };
}

/**
 * What "Use everywhere" would replace: the memories (stored as presets, SPEC §13 D31) and "All
 * tools" that hold their own value.
 */
export interface Replaced {
  presets: string[];
  allTools: boolean;
}

/** Own values below the app level, piece values excluded (SPEC §13 D3). */
export function replacedBySetForAll(settings: SettingsApi, def: SettingDef): Replaced {
  const presets = new Set<string>();
  let allTools = false;
  for (const e of settings.entries({ id: def.id })) {
    if (e.level !== 'preset' && e.level !== 'tool') continue;
    if (e.scope.preset !== undefined) presets.add(e.scope.preset);
    else allTools = true;
  }
  return { presets: [...presets], allTools };
}

/**
 * Tools that hold their own "All tools" value of a shared setting shown at app level (Notes and
 * tuning, Hands-free).
 */
export function toolsWithOwnValue(
  settings: SettingsApi,
  def: SettingDef,
  target: SettingsTarget,
): string[] {
  if (target.kind === 'tool') return [];
  const tools: string[] = [];
  for (const e of settings.entries({ id: def.id, level: 'tool' })) {
    if (e.scope.preset === undefined && e.scope.tool !== undefined && !tools.includes(e.scope.tool))
      tools.push(e.scope.tool);
  }
  return tools;
}

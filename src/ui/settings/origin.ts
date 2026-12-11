import { isValidValue, type SettingDef, type SettingsApi } from '../../core/settings';
import { targetLevel, type SettingsTarget } from './select';

/**
 * Where a row's value falls back to when its own value at the drawer's scope is cleared
 * (SPEC §5, T39): the next less specific level that holds a valid value, else the default.
 */
export interface Fallback {
  value: unknown;
  source: 'preset' | 'app' | 'default';
}

export function fallbackOf(
  settings: SettingsApi,
  def: SettingDef,
  target: SettingsTarget,
): Fallback {
  const entries = settings.entries({ id: def.id }).filter((e) => isValidValue(def, e.value));
  if (target.kind === 'tool' && target.preset !== undefined) {
    const own = entries.find(
      (e) => e.level === 'preset' && e.scope.preset === target.preset && e.scope.tool === undefined,
    );
    if (own) return { value: own.value, source: 'preset' };
  }
  if (target.kind !== 'app') {
    const app = entries.find((e) => e.level === 'app');
    if (app) return { value: app.value, source: 'app' };
  }
  return { value: def.default, source: 'default' };
}

/** What "Use everywhere" would replace: the presets and "All tools" that hold their own value. */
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
 * Tools that hold their own value of a shared setting in the drawer's scope (Notes and tuning,
 * Hands-free): Whole app → their "All tools" values; Preset X → their values in preset X.
 */
export function toolsWithOwnValue(
  settings: SettingsApi,
  def: SettingDef,
  target: SettingsTarget,
): string[] {
  if (target.kind === 'tool' || targetLevel(target) === 'piece') return [];
  const tools: string[] = [];
  for (const e of settings.entries({ id: def.id, level: 'tool' })) {
    const inScope =
      target.kind === 'preset' ? e.scope.preset === target.preset : e.scope.preset === undefined;
    if (inScope && e.scope.tool !== undefined && !tools.includes(e.scope.tool))
      tools.push(e.scope.tool);
  }
  return tools;
}

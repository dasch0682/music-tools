import {
  SETTING_LEVELS,
  type SettingDef,
  type SettingLevel,
  type SettingScope,
  type SettingsApi,
} from '../../core/settings';
import type { Pickers } from './pickers';

/**
 * Where a settings row writes: the whole app, one preset, or one tool (SPEC §5). Each drawer's
 * scope selector picks it (`scope.ts`, SPEC §13 D25).
 */
export type SettingsTarget =
  | { kind: 'app' }
  | { kind: 'preset'; preset: string }
  /** `preset` omitted = the tool's values in "All tools". */
  | { kind: 'tool'; tool: string; preset?: string };

export function targetLevel(target: SettingsTarget): SettingLevel {
  return target.kind;
}

export function targetScope(target: SettingsTarget): SettingScope {
  switch (target.kind) {
    case 'app':
      return {};
    case 'preset':
      return { preset: target.preset };
    case 'tool':
      return target.preset === undefined
        ? { tool: target.tool }
        : { preset: target.preset, tool: target.tool };
  }
}

/**
 * Whether the generic UI can show this setting: not `hidden`, and either a picker is given for
 * it (see `pickers.ts`, SPEC §13 D6) or its type has a generic control (boolean, number, enum,
 * or string with options). A setting with a single option is not listed. Other `json` and free-text strings need their own control.
 */
export function isListed(def: SettingDef, pickers: Pickers = {}): boolean {
  if (def.hidden) return false;
  // A choice with a single option has nothing to choose (T40): it comes back with a second one.
  if (def.options !== undefined && def.options.length < 2) return false;
  if (pickers[def.id]) return true;
  if (def.type === 'json') return false;
  if (def.type === 'string' || def.type === 'enum') return (def.options?.length ?? 0) > 0;
  return true;
}

/** `<owner>.<name>` → owner (the tool id or core area). */
const ownerOf = (id: string) => id.split('.')[0] ?? '';

/**
 * The settings the old target select showed for a target: listed settings that may be set at the
 * target's level; for a tool, its own settings and shared (non-tool) ones. Drawers now pick their
 * rows with `drawerRows` (`scope.ts`); this stays the reference of the capability test (D25).
 */
export function defsForTarget(
  defs: readonly SettingDef[],
  target: SettingsTarget,
  toolIds: readonly string[],
  pickers: Pickers = {},
): SettingDef[] {
  const level = targetLevel(target);
  return defs.filter((d) => {
    if (!isListed(d, pickers) || !d.levels.includes(level)) return false;
    if (target.kind !== 'tool') return true;
    const owner = ownerOf(d.id);
    return owner === target.tool || !toolIds.includes(owner);
  });
}

/**
 * How many values "Set for all" at this target would clear: lower levels inside its scope,
 * piece values excluded (SPEC §13 D3).
 */
export function overridesBelow(
  settings: SettingsApi,
  def: SettingDef,
  target: SettingsTarget,
): number {
  const level = targetLevel(target);
  const lower: readonly SettingLevel[] = SETTING_LEVELS.slice(
    SETTING_LEVELS.indexOf(level) + 1,
  ).filter((l) => l !== 'piece');
  return settings
    .entries({ id: def.id })
    .filter(
      (e) =>
        lower.includes(e.level) && (target.kind !== 'preset' || e.scope.preset === target.preset),
    ).length;
}

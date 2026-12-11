import type { SettingDef } from '../../core/settings';
import {
  HANDSFREE_TOOLS,
  SETTINGS_MAP,
  TOOL_DRAWERS,
  TOOL_MUSIC,
  defsForDrawer,
  isFeatureSetting,
  type DrawerId,
} from './drawers';
import type { SettingsTarget } from './select';

/**
 * Scope selector of a settings drawer (SPEC §5, §13 D25, owner decision 5). Three scopes:
 * - `app` "Whole app": level app, scope {} (the starting value for every preset and All tools);
 * - `preset` "Preset X": in a tool drawer level tool, scope {preset X, tool}; in a common drawer
 *   level preset, scope {preset X};
 * - `all` "All tools": tool drawers only, level tool, scope {tool}.
 */
export type ScopeChoice = 'app' | 'preset' | 'all';

/** The view the settings were opened from: a preset (with its tools), All tools, or launch. */
export interface SettingsView {
  /** Preset shown; omitted in All tools and on the launch screen. */
  preset?: string | undefined;
  /** Tools of the view (none on the launch screen). */
  tools: readonly string[];
}

export const COMMON_DRAWERS: readonly DrawerId[] = ['music', 'handsfree', 'display'];

export const isToolDrawer = (drawer: DrawerId): boolean => TOOL_DRAWERS.includes(drawer);

/** Whether the drawer has a scope selector (tool and common drawers; not the app-only ones). */
export const hasScopeSelector = (drawer: DrawerId): boolean =>
  isToolDrawer(drawer) || COMMON_DRAWERS.includes(drawer);

/**
 * Scopes offered in a drawer, in display order. Since D31 the app has one view (All tools), so a
 * drawer offers one scope and shows no selector: tool drawers All tools (the tool's values),
 * common drawers Whole app. A preset view (no longer opened) keeps the D25 choices: Whole app,
 * plus Preset X (tool drawers: when preset X holds the tool). App-only drawers: none.
 */
export function scopeChoices(drawer: DrawerId, view: SettingsView): ScopeChoice[] {
  if (!hasScopeSelector(drawer)) return [];
  if (!isToolDrawer(drawer)) return view.preset !== undefined ? ['app', 'preset'] : ['app'];
  if (view.preset !== undefined) return view.tools.includes(drawer) ? ['app', 'preset'] : ['app'];
  return view.tools.length > 0 ? ['all'] : ['app'];
}

/** The current view's scope when the drawer offers it, else Whole app. */
export function defaultScope(drawer: DrawerId, view: SettingsView): ScopeChoice {
  const choices = scopeChoices(drawer, view);
  return choices.find((c) => c !== 'app') ?? 'app';
}

/** Where a choice writes, as a settings target (level and scope: `select.ts`). */
export function scopeTarget(
  drawer: DrawerId,
  choice: ScopeChoice,
  preset: string | undefined,
): SettingsTarget {
  if (choice === 'app') return { kind: 'app' };
  if (isToolDrawer(drawer)) {
    return choice === 'preset' && preset !== undefined
      ? { kind: 'tool', tool: drawer, preset }
      : { kind: 'tool', tool: drawer };
  }
  return preset !== undefined ? { kind: 'preset', preset } : { kind: 'app' };
}

/** Rows of a drawer for one choice, grouped as shown. */
export interface DrawerRows {
  /** Written at the chosen scope: a tool's own settings, or a common drawer's settings. */
  own: SettingDef[];
  /** Shared music values shown as the tool's own (tool drawers at Preset X / All tools). */
  music: SettingDef[];
  /** Hands-free switches shown as the tool's own (tool drawers at Preset X / All tools). */
  handsfree: SettingDef[];
  /** The tool's "Shown on screen" switches. */
  features: SettingDef[];
  /** App-only settings: always written at app level, marked "Applies to the whole app". */
  appWide: SettingDef[];
  /** Drawers whose shared values a tool drawer at Whole app links to instead of showing them. */
  links: DrawerId[];
}

const byIds = (defs: readonly SettingDef[], ids: readonly string[]) =>
  ids.flatMap((id) => defs.filter((d) => d.id === id));

/**
 * The rows of a drawer for a choice. `defs` are the settings the generic UI lists (`isListed`).
 * A row is shown only when its setting may be set at the level the choice writes.
 */
export function drawerRows(
  drawer: DrawerId,
  choice: ScopeChoice,
  defs: readonly SettingDef[],
): DrawerRows {
  const rows: DrawerRows = {
    own: [],
    music: [],
    handsfree: [],
    features: [],
    appWide: [],
    links: [],
  };
  const inDrawer = defsForDrawer(defs, drawer);
  const isAppOnly = (d: SettingDef) => d.levels.every((l) => l === 'app');
  if (!hasScopeSelector(drawer)) {
    rows.appWide = inDrawer.filter((d) => d.levels.includes('app'));
    return rows;
  }
  const level = choice === 'app' ? 'app' : isToolDrawer(drawer) ? 'tool' : 'preset';
  const allowed = (d: SettingDef) => d.levels.includes(level);
  if (!isToolDrawer(drawer)) {
    rows.own = inDrawer.filter((d) => !isAppOnly(d) && allowed(d));
    rows.appWide = inDrawer.filter(isAppOnly);
    return rows;
  }
  rows.own = inDrawer.filter((d) => !isFeatureSetting(d.id) && allowed(d));
  rows.features = inDrawer.filter((d) => isFeatureSetting(d.id) && allowed(d));
  const music = TOOL_MUSIC[drawer] ?? [];
  const handsfree = HANDSFREE_TOOLS.includes(drawer) ? SETTINGS_MAP.handsfree : [];
  if (choice === 'app') {
    // Writing them here would change every tool: link to their common drawer instead.
    if (music.length > 0) rows.links.push('music');
    if (handsfree.length > 0) rows.links.push('handsfree');
    return rows;
  }
  rows.music = byIds(defs, music).filter(allowed);
  rows.handsfree = byIds(defs, handsfree).filter(allowed);
  return rows;
}

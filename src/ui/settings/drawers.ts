/**
 * The settings home (SPEC §5, §13 D23): groups of drawers, and the static settings map (drawer →
 * setting ids). Every setting the generic UI lists must be here: `drawers.test.ts` fails when a
 * newly registered one has no drawer. Rows are shown in the order of the map.
 */

export const DRAWER_GROUPS = [
  { id: 'tools', drawers: ['tuner', 'metronome', 'drone', 'recorder', 'looper'] },
  { id: 'common', drawers: ['music', 'handsfree', 'display'] },
  { id: 'app', drawers: ['language', 'storage', 'help'] },
] as const;

export type DrawerId = (typeof DRAWER_GROUPS)[number]['drawers'][number];

export const DRAWER_IDS: readonly DrawerId[] = DRAWER_GROUPS.flatMap((g) => [...g.drawers]);

export const isDrawerId = (id: string): id is DrawerId =>
  (DRAWER_IDS as readonly string[]).includes(id);

export const TOOL_DRAWERS: readonly DrawerId[] = DRAWER_GROUPS[0].drawers;

const ids = (owner: string, names: readonly string[]) => names.map((n) => `${owner}.${n}`);

export const SETTINGS_MAP: Readonly<Record<DrawerId, readonly string[]>> = {
  tuner: [
    ...ids('tuner', ['tuning', 'sensitivity']),
    ...ids('tuner.feature', ['note', 'needle', 'strings', 'cents']),
  ],
  metronome: [
    ...ids('metronome', ['tempo', 'beats', 'unit', 'countIn', 'subdivision', 'swing']),
    ...ids('metronome', ['sound', 'silent', 'vibrate']),
    ...ids('metronome.feature', ['tempo', 'tap', 'meter']),
  ],
  drone: [
    ...ids('drone', ['sound', 'volume', 'fadeIn', 'fadeOut']),
    ...ids('drone.feature', ['note', 'sound', 'volume', 'fade', 'reference']),
  ],
  recorder: ids('recorder.feature', ['takes', 'export', 'looper', 'meter']),
  looper: ids('looper.feature', ['tracks']),
  music: ids('core.music', ['a4', 'transposition', 'noteNaming', 'temperament']),
  handsfree: ids('core.handsfree', ['keyboard', 'pedal', 'tapZone']),
  display: ['core.theme', 'core.textSize', 'core.wakeLock.timeoutMinutes'],
  language: ['core.language.enabled', 'core.defaultPreset'],
  storage: ids('core.storage', ['maxDataMb', 'maxFileMb']),
  help: [],
};

/**
 * Shared music values a tool drawer also shows as the tool's own values, at "Preset X" or "All
 * tools" scope only (SPEC §13 D21, D25). Only the tools whose code reads them: the Tuner does not
 * read the temperament; the Metronome, Recorder and Looper read none (the Metronome's mini drone
 * reads them in the Drone's scope). Everyone else edits them in Notes and tuning.
 */
export const TOOL_MUSIC: Readonly<Partial<Record<DrawerId, readonly string[]>>> = {
  tuner: ids('core.music', ['a4', 'transposition', 'noteNaming']),
  drone: ids('core.music', ['a4', 'transposition', 'noteNaming', 'temperament']),
};

/**
 * Tool drawers that also show one Hands-free row (the three switches behind a button, at Preset X
 * or All tools scope; SPEC §13 D28, T42): tools with hands-free actions (SPEC §8, §13 D25; `drawers.test.ts` checks it against the registry).
 */
export const HANDSFREE_TOOLS: readonly DrawerId[] = ['tuner', 'metronome', 'drone', 'recorder'];

/**
 * Entries (buttons, not settings) of a drawer that a route can point to (T44), by id; the Storage
 * drawer's entries (SPEC §13 D29).
 */
export const ENTRY_IDS: Readonly<Partial<Record<DrawerId, readonly string[]>>> = {
  storage: ['backup', 'restore', 'settingsFile', 'history'],
};

/** Ids a route can name in a drawer: its settings, the shared music values it shows, its entries. */
export const isKnownTarget = (drawer: DrawerId, id: string): boolean =>
  SETTINGS_MAP[drawer].includes(id) ||
  (TOOL_MUSIC[drawer]?.includes(id) ?? false) ||
  (ENTRY_IDS[drawer]?.includes(id) ?? false);

/** A tool's feature switches, shown apart from its own settings. */
export const isFeatureSetting = (id: string): boolean => id.split('.')[1] === 'feature';

/**
 * Unit shown next to a number field (i18n key) for settings declared in `src/core`; a tool's own
 * settings carry `SettingDef.unitKey` (T40).
 */
export const UNITS: Readonly<Record<string, string>> = {
  'core.music.a4': 'settings.unit.hz',
  'core.storage.maxDataMb': 'settings.unit.mb',
  'core.storage.maxFileMb': 'settings.unit.mb',
  'core.wakeLock.timeoutMinutes': 'settings.unit.minutes',
};

/** Short hint under a row (i18n key) for settings declared in `src/core`; see `SettingDef.hintKey`. */
export const HINTS: Readonly<Record<string, string>> = {
  'core.handsfree.keyboard': 'handsfree.hint.keyboard',
  'core.handsfree.pedal': 'handsfree.hint.pedal',
  'core.handsfree.tapZone': 'handsfree.hint.tapZone',
  'core.music.a4': 'core.music.hint.a4',
  'core.music.transposition': 'core.music.hint.transposition',
  'core.music.noteNaming': 'core.music.hint.noteNaming',
  'core.storage.maxDataMb': 'core.storage.hint.maxDataMb',
  'core.storage.maxFileMb': 'core.storage.hint.maxFileMb',
  'core.wakeLock.timeoutMinutes': 'core.wakelock.hint.timeoutMinutes',
};

/** Name of a drawer: a tool's drawer is named like its tab. */
export const drawerNameKey = (id: DrawerId): string =>
  TOOL_DRAWERS.includes(id) ? `${id}.name` : `settings.drawer.${id}`;

/** The settings of a drawer among `defs`, in the order of the map. */
export function defsForDrawer<T extends { id: string }>(defs: readonly T[], id: DrawerId): T[] {
  return SETTINGS_MAP[id].flatMap((settingId) => defs.filter((d) => d.id === settingId));
}

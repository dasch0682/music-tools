import type { SettingValue } from '../settings/types';
import { SETTINGS_SCHEMA_VERSION } from './version';

/**
 * Migration steps of the settings schema (SPEC §7, §13 D8). A step upgrades a payload from
 * version `from` to `to` (= `from + 1`). Never edit a released step: append a new one.
 *
 * What a step lists is also what the CI check compares with the registry snapshots
 * (`schema.ci.test.ts`): every renamed, removed, added or reinterpreted setting must be named.
 */
export interface MigrationStep {
  from: number;
  to: number;
  /** One line for the changelog and the notice tests. */
  summary: string;
  /** Old setting id → new id. Values (all levels, piece overrides included) are moved. */
  renamed?: Readonly<Record<string, string>>;
  /** Setting ids that no longer exist: their values (all levels) are dropped. */
  removed?: readonly string[];
  /** Setting ids new in `to`. Nothing is written: a missing value reads as the default. */
  added?: readonly string[];
  /**
   * Setting ids whose type, levels, options, range or default changed. A converter in `convert`
   * maps old values to new ones (return `undefined` to drop the value); without one the value
   * is kept and checked against the new definition when loaded.
   */
  reinterpreted?: readonly string[];
  /** Value converters by NEW setting id. */
  convert?: Readonly<Record<string, (value: SettingValue) => SettingValue | undefined>>;
  /**
   * Runs after renames, removals and converters, for changes that need several settings at once
   * (e.g. a new value built from two old ones). Gets and returns the whole entry list; keep the
   * entries' other fields (level, scope, tool) as they are.
   */
  adjust?: <E extends HasSetting>(entries: readonly E[]) => E[];
}

export const MIGRATIONS: readonly MigrationStep[] = [
  {
    from: 0,
    to: 1,
    summary:
      'Payloads made before settings were versioned. Version 1 covers every setting present at T27, so nothing is renamed, removed or converted.',
  },
  {
    from: 1,
    to: 2,
    summary:
      'T15 Tuner Listen mode: shared A4 reference (default 440 Hz), transposition (default concert) and note naming (default: follow the language); Tuner sensitivity (default 50) and feature visibility (default shown). Nothing is renamed, removed or converted.',
    added: [
      'core.music.a4',
      'core.music.noteNaming',
      'core.music.transposition',
      'tuner.feature.cents',
      'tuner.feature.needle',
      'tuner.feature.note',
      'tuner.feature.reference',
      'tuner.feature.sensitivity',
      'tuner.sensitivity',
    ],
  },
  {
    from: 2,
    to: 3,
    summary:
      'T16 Tuner string presets: string preset (default chromatic, i.e. no preset) and its feature visibility (default shown). Nothing is renamed, removed or converted.',
    added: ['tuner.feature.strings', 'tuner.tuning'],
  },
  {
    from: 3,
    to: 4,
    summary:
      'T18 Metronome: tempo (default 120), beats per bar (default 4), beat unit (default 4), accent per beat (default: first beat loud, others normal), count-in bars (default 0 = off) and feature visibility (default shown). Nothing is renamed, removed or converted.',
    added: [
      'metronome.accents',
      'metronome.beats',
      'metronome.countIn',
      'metronome.feature.accents',
      'metronome.feature.countIn',
      'metronome.feature.meter',
      'metronome.feature.tap',
      'metronome.feature.tempo',
      'metronome.tempo',
      'metronome.unit',
    ],
  },
  {
    from: 4,
    to: 5,
    summary:
      'T19 Metronome: subdivision (default none), swing (default 50 % = straight), click sound (default beep), silent mode (default off), vibration (default off) and feature visibility of subdivisions, silent mode and click sound (default shown). Nothing is renamed, removed or converted.',
    added: [
      'metronome.feature.silent',
      'metronome.feature.sound',
      'metronome.feature.subdivisions',
      'metronome.silent',
      'metronome.sound',
      'metronome.subdivision',
      'metronome.swing',
      'metronome.vibrate',
    ],
  },
  {
    from: 5,
    to: 6,
    summary:
      'T20 Drone: shared temperament (default equal), drone note (default A) and octave (default 3), sound (default organ), volume (default 60), fade-in and fade-out (default 0.5 s) and feature visibility (default shown). Nothing is renamed, removed or converted.',
    added: [
      'core.music.temperament',
      'drone.fadeIn',
      'drone.fadeOut',
      'drone.feature.fade',
      'drone.feature.note',
      'drone.feature.reference',
      'drone.feature.sound',
      'drone.feature.volume',
      'drone.note',
      'drone.octave',
      'drone.sound',
      'drone.volume',
    ],
  },
  {
    from: 6,
    to: 7,
    summary:
      'T23 Recorder: feature visibility of takes, export/share, open in looper and the storage meter (default shown). Nothing is renamed, removed or converted.',
    added: [
      'recorder.feature.export',
      'recorder.feature.looper',
      'recorder.feature.meter',
      'recorder.feature.takes',
    ],
  },
  {
    from: 7,
    to: 8,
    summary:
      'T24 Looper: feature visibility of the track list (default shown). Nothing is renamed, removed or converted.',
    added: ['looper.feature.tracks'],
  },
  {
    from: 8,
    to: 9,
    summary:
      'SPEC §13 D16 languages model: the additional languages (core.language.extra) become the ordered list of enabled languages (core.language.enabled), which always includes the default language (core.language, unchanged). New list = old default first, then the old additional languages in app order; default kept.',
    renamed: { 'core.language.extra': 'core.language.enabled' },
    reinterpreted: ['core.language.enabled'],
    adjust: languagesV9,
  },
  {
    from: 9,
    to: 10,
    summary:
      "SPEC §13 D27: controls in a tool's Advanced settings panel are always shown, so their visibility switches (Tuner sensitivity and A4 reference; Metronome accents, subdivisions, silent mode, count-in and click sound) are removed. Their values are dropped; nothing is renamed or converted.",
    removed: [
      'metronome.feature.accents',
      'metronome.feature.countIn',
      'metronome.feature.silent',
      'metronome.feature.sound',
      'metronome.feature.subdivisions',
      'tuner.feature.reference',
      'tuner.feature.sensitivity',
    ],
  },
  {
    from: 10,
    to: 11,
    summary:
      'Simplification: the app keeps only the Tuner, the Metronome and the Drone. The Recorder and Looper feature switches and the data space and per-file limits are removed. Their values are dropped; nothing is renamed or converted.',
    removed: [
      'core.storage.maxDataMb',
      'core.storage.maxFileMb',
      'looper.feature.tracks',
      'recorder.feature.export',
      'recorder.feature.looper',
      'recorder.feature.meter',
      'recorder.feature.takes',
    ],
  },
  {
    from: 11,
    to: 12,
    summary:
      'Presets become memories (D31): the app opens on its tools, so the default preset is removed. Its value is dropped; nothing is renamed or converted.',
    removed: ['core.defaultPreset'],
  },
];

/**
 * Step 8 -> 9 (D16): build `core.language.enabled` from the old default (`core.language`, else
 * `en`) and the old additional languages (already renamed to `core.language.enabled`), in the
 * order the old quick switch showed them: default first, then the others in app order. Frozen
 * with the language list of that version; do not change.
 */
function languagesV9<E extends HasSetting>(entries: readonly E[]): E[] {
  const CODES = ['en', 'es', 'fr'];
  const slot = (e: E) => JSON.stringify({ ...e, id: 0, value: 0 });
  const slots = new Map<string, { language?: E; enabled?: E }>();
  for (const e of entries) {
    if (e.id !== 'core.language' && e.id !== 'core.language.enabled') continue;
    const s = slots.get(slot(e)) ?? {};
    if (e.id === 'core.language') s.language = e;
    else s.enabled = e;
    slots.set(slot(e), s);
  }
  const built = new Map<string, E>();
  for (const [key, { language, enabled }] of slots) {
    const base = (enabled ?? language) as E;
    const first =
      typeof language?.value === 'string' && CODES.includes(language.value) ? language.value : 'en';
    const extra = Array.isArray(enabled?.value) ? (enabled.value as unknown[]) : [];
    const list = [first, ...CODES.filter((c) => c !== first && extra.includes(c))];
    built.set(key, { ...base, id: 'core.language.enabled', value: list });
  }
  const out = entries.filter((e) => e.id !== 'core.language.enabled');
  return [...out, ...built.values()];
}

/** Something with a setting id and a value (setting entries, shared entries). */
export interface HasSetting {
  id: string;
  value: SettingValue;
}

export class MigrationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationError';
  }
}

/**
 * Bring entries from schema version `from` up to `to` (default: current), step by step. Renamed
 * settings are moved, removed ones dropped, converters applied; settings added since get their
 * default by not being there. Works the same for every level, so piece overrides are mapped like
 * app values. If both an old and a new id are present, the new one wins.
 * Throws `MigrationError` when there is no step chain from `from` to `to`.
 */
export function migrateEntries<E extends HasSetting>(
  entries: readonly E[],
  from: number,
  to: number = SETTINGS_SCHEMA_VERSION,
  steps: readonly MigrationStep[] = MIGRATIONS,
): E[] {
  let list = entries.map((e) => ({ ...e }));
  for (let v = from; v < to; v++) {
    const step = steps.find((s) => s.from === v && s.to === v + 1);
    if (!step) throw new MigrationError(`No migration from settings version ${v} to ${v + 1}`);
    list = applyStep(list, step);
  }
  return list;
}

function applyStep<E extends HasSetting>(list: E[], step: MigrationStep): E[] {
  const removed = new Set(step.removed ?? []);
  // Same slot = everything but the id and the value (level, scope, tool).
  const slotKey = (e: E) => JSON.stringify([e.id, { ...e, id: 0, value: 0 }]);
  const out: { entry: E; moved: boolean }[] = [];
  for (const e of list) {
    if (removed.has(e.id)) continue;
    const id = step.renamed?.[e.id] ?? e.id;
    const convert = step.convert?.[id];
    const value = convert ? convert(e.value) : e.value;
    if (value === undefined) continue;
    out.push({ entry: { ...e, id, value }, moved: id !== e.id });
  }
  // A value already stored under the new id wins over one moved from the old id.
  const taken = new Set(out.filter((o) => !o.moved).map((o) => slotKey(o.entry)));
  const kept = out.filter((o) => !o.moved || !taken.has(slotKey(o.entry))).map((o) => o.entry);
  return step.adjust ? step.adjust(kept) : kept;
}

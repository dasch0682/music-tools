/**
 * Settings schema version (SPEC §7, §13 D8). Bump it whenever a setting is added, renamed,
 * removed or reinterpreted (type, allowed levels, options, range, default or meaning), and in
 * the same change:
 *  1. append the step `{ from: <old>, to: <new> }` to `MIGRATIONS` (`migrations.ts`),
 *  2. save the registry snapshot: `UPDATE_SCHEMA_SNAPSHOT=1 npm test -- src/core/schema`,
 *  3. add an old sample file `samples/v<old>-*.json` that the migration test loads.
 * `schema.ci.test.ts` fails when any of these is missing.
 *
 * Version 0 is a payload made before settings were versioned (older share links). Version 1
 * covers every setting present when T27 merged, including the T26 data limits. Version 2 adds
 * the shared music settings (A4, transposition, note naming) and the Tuner's settings (T15).
 * Version 3 adds the Tuner string preset and its feature switch (T16). Version 4 adds the
 * Metronome's settings and feature switches (T18). Version 5 adds the Metronome's subdivision,
 * swing, click sound, silent mode and vibration settings and their feature switches (T19).
 * Version 6 adds the shared temperament setting and the Drone's settings and feature switches
 * (T20). Version 7 adds the Recorder's feature switches (T23). Version 8 adds the Looper's
 * feature switch (T24). Version 9 replaces the
 * additional languages with the ordered list of enabled languages incl. the default (D16).
 * Version 10 removes the visibility switches of the Tuner's and Metronome's Advanced settings
 * panel controls (D27). Version 11 removes the Recorder and Looper feature switches and the data
 * limits: the app keeps only the Tuner, the Metronome and the Drone. Version 12 removes the
 * default preset: presets become memories and the app opens on its tools (D31).
 */
export const SETTINGS_SCHEMA_VERSION = 12;

/** Version of this app (`package.json`), recorded in every settings payload. */
export const APP_VERSION: string = __APP_VERSION__;

/** Versions stamped into every settings payload (share link, settings file, history entry). */
export interface VersionStamp {
  schemaVersion: number;
  appVersion: string;
}

export const currentStamp = (): VersionStamp => ({
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  appVersion: APP_VERSION,
});

export type VersionRelation = 'older' | 'same' | 'newer';

/** How a payload's schema version relates to this app's. */
export function compareSchema(
  version: number,
  current: number = SETTINGS_SCHEMA_VERSION,
): VersionRelation {
  return version < current ? 'older' : version > current ? 'newer' : 'same';
}

/** A usable schema version: a whole number, 0 or more. */
export const isSchemaVersion = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

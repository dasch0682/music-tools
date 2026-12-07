import { isPreset, type Preset } from '../presets';
import { isEntry, isValidValue, slotScope, type SettingEntry, type SettingsApi } from '../settings';
import { migrateEntries } from './migrations';
import {
  SETTINGS_SCHEMA_VERSION,
  compareSchema,
  currentStamp,
  isSchemaVersion,
  type VersionStamp,
} from './version';

/**
 * Settings channel payloads (SPEC §7, §13 D8): the settings file and the entries of the settings
 * history. Both hold settings and presets only (never data) and carry the schema version and
 * the app version. Share links (`core/sharing`) use the same version check.
 */

/** The settings and presets of the app at one moment. */
export interface SettingsState {
  entries: SettingEntry[];
  presets: Preset[];
}

/** Marker so a file of another app is rejected early. */
export const SETTINGS_FILE_APP = 'mustrain-settings';
/** Layout of the file itself (the settings schema version is separate). */
export const SETTINGS_FILE_FORMAT = 1;
export const SETTINGS_FILE_EXTENSION = '.mustrain-settings.json';
export const SETTINGS_FILE_TYPE = 'application/json';

/** A settings payload as read, not yet checked against this app's settings. */
export interface SettingsDoc {
  schemaVersion: number;
  /** Version of the app that made it; absent in payloads from before versioning. */
  appVersion?: string;
  entries: unknown[];
  presets: unknown[];
}

export interface SettingsFile extends SettingsState, VersionStamp {
  app: typeof SETTINGS_FILE_APP;
  format: number;
  /** ISO time the file was made. */
  createdAt: string;
}

export class SettingsFileError extends Error {
  constructor(
    readonly code: 'format' | 'format-version',
    message: string,
  ) {
    super(message);
    this.name = 'SettingsFileError';
  }
}

/** Raised by `prepareLoad` for a payload made by a newer version, unless `allowNewer` is set. */
export class NewerVersionError extends Error {
  constructor(
    readonly fileSchemaVersion: number,
    readonly fileAppVersion: string | undefined,
  ) {
    super(`Settings made by a newer version (${fileSchemaVersion})`);
    this.name = 'NewerVersionError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object';

/** The file for the current settings, stamped with the schema and app versions. */
export function buildSettingsFile(state: SettingsState, now: Date = new Date()): SettingsFile {
  return {
    app: SETTINGS_FILE_APP,
    format: SETTINGS_FILE_FORMAT,
    ...currentStamp(),
    createdAt: now.toISOString(),
    entries: state.entries,
    presets: state.presets,
  };
}

/** `mustrain-settings-2026-12-07.mustrain-settings.json` */
export const settingsFileName = (date: Date = new Date()) =>
  `mustrain-settings-${date.toISOString().slice(0, 10)}${SETTINGS_FILE_EXTENSION}`;

export const settingsFileText = (file: SettingsFile) => JSON.stringify(file, null, 2);

/** Text of a settings file to a payload. Throws `SettingsFileError`. */
export function parseSettingsFile(text: string): SettingsDoc {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SettingsFileError('format', 'Not valid JSON');
  }
  if (!isObject(raw) || raw.app !== SETTINGS_FILE_APP) {
    throw new SettingsFileError('format', 'Not a settings file');
  }
  if (!isSchemaVersion(raw.format) || raw.format < 1) {
    throw new SettingsFileError('format', 'No file format');
  }
  if (raw.format > SETTINGS_FILE_FORMAT) {
    throw new SettingsFileError('format-version', 'File layout made by a newer app');
  }
  // A file without a settings schema version is refused: every file holds it (D8).
  if (!isSchemaVersion(raw.schemaVersion)) {
    throw new SettingsFileError('format', 'No settings version');
  }
  if (!Array.isArray(raw.entries) || !Array.isArray(raw.presets)) {
    throw new SettingsFileError('format', 'Missing settings or presets');
  }
  return {
    schemaVersion: raw.schemaVersion,
    ...(typeof raw.appVersion === 'string' && { appVersion: raw.appVersion }),
    entries: raw.entries,
    presets: raw.presets,
  };
}

/** What happened while preparing a payload; the UI turns each into a notice. */
export type LoadNotice =
  | { kind: 'upgraded'; from: number; to: number }
  | { kind: 'newer'; fileVersion: number; appVersion: number }
  | { kind: 'unknown-settings'; count: number }
  | { kind: 'invalid-values'; count: number }
  | { kind: 'unknown-pieces'; count: number; pieceIds: string[] };

export interface PreparedLoad {
  /** Ready to apply: migrated, and cleaned of what this app cannot use. */
  state: SettingsState;
  /** Schema version of the payload and of this app. */
  fromVersion: number;
  toVersion: number;
  fileAppVersion: string | undefined;
  relation: 'older' | 'same' | 'newer';
  notices: LoadNotice[];
}

export interface PrepareOptions {
  /** Load a payload made by a newer version anyway (unknown settings are ignored). */
  allowNewer?: boolean;
  /** Whether the app has this piece. Default: none (Pieces arrive later, L06). */
  hasPiece?: (pieceId: string) => boolean;
}

/**
 * Check and migrate a payload for this app. Same version: loaded as is. Older: migrated step by
 * step with an `upgraded` notice. Newer: throws `NewerVersionError` unless `allowNewer`; then
 * what the app does not know is ignored and a `newer` notice is added. Settings that are not
 * registered, not allowed at their level or invalid are dropped and counted; overrides for a
 * piece the app does not have are ignored with a notice. Nothing is written.
 */
export function prepareLoad(
  doc: SettingsDoc,
  settings: SettingsApi,
  options: PrepareOptions = {},
): PreparedLoad {
  const toVersion = SETTINGS_SCHEMA_VERSION;
  const relation = compareSchema(doc.schemaVersion);
  if (relation === 'newer' && !options.allowNewer) {
    throw new NewerVersionError(doc.schemaVersion, doc.appVersion);
  }
  const notices: LoadNotice[] = [];

  let invalid = 0;
  const shaped: SettingEntry[] = [];
  for (const raw of doc.entries) {
    if (isEntry(raw)) shaped.push(raw);
    else invalid++;
  }
  const migrated =
    relation === 'older' ? migrateEntries(shaped, doc.schemaVersion, toVersion) : shaped;
  if (relation === 'older') {
    notices.push({ kind: 'upgraded', from: doc.schemaVersion, to: toVersion });
  }
  if (relation === 'newer') {
    notices.push({ kind: 'newer', fileVersion: doc.schemaVersion, appVersion: toVersion });
  }

  // Presets first: preset-scoped values must belong to one of them.
  const seen = new Set<string>();
  const presets = doc.presets
    .filter(isPreset)
    .filter((p) => !seen.has(p.id) && !!seen.add(p.id))
    .sort((a, b) => a.order - b.order)
    .map((p, order) => ({ ...p, toolIds: [...p.toolIds], order }));
  invalid += doc.presets.length - presets.length;

  const hasPiece = options.hasPiece ?? (() => false);
  let unknown = 0;
  const strangers = new Set<string>();
  let strangerCount = 0;
  const entries: SettingEntry[] = [];
  for (const e of migrated) {
    const def = settings.getDef(e.id);
    const slot = slotScope(e.level, e.scope);
    if (!def) unknown++;
    else if (!slot || !def.levels.includes(e.level) || !isValidValue(def, e.value)) invalid++;
    else if (e.level === 'piece' && !hasPiece(slot.piece as string)) {
      strangerCount++;
      strangers.add(slot.piece as string);
    } else if (slot.preset !== undefined && !seen.has(slot.preset)) invalid++;
    else entries.push({ id: e.id, level: e.level, scope: slot, value: e.value });
  }
  if (unknown > 0) notices.push({ kind: 'unknown-settings', count: unknown });
  if (invalid > 0) notices.push({ kind: 'invalid-values', count: invalid });
  if (strangerCount > 0) {
    notices.push({ kind: 'unknown-pieces', count: strangerCount, pieceIds: [...strangers] });
  }

  return {
    state: { entries, presets },
    fromVersion: doc.schemaVersion,
    toVersion,
    fileAppVersion: doc.appVersion,
    relation,
    notices,
  };
}

import {
  SETTINGS_SCHEMA_VERSION,
  compareSchema,
  currentStamp,
  isSchemaVersion,
  migrateEntries,
} from '../schema';
import { isValidValue, type SettingEntry, type SettingsApi } from '../settings';
import type { PresetsApi, Preset, PresetSource } from '../presets';
import { buildLink, decodePayload, extractShareText } from './codec';
import {
  SHARE_APP,
  SHARE_VERSION,
  ShareError,
  type SharedEntry,
  type SharePayload,
  type SharePreview,
} from './types';

/**
 * Preset sharing (SPEC §6): build a payload from a preset or from the current configuration,
 * and validate and apply one. No network: link and file are plain text.
 */

/**
 * Longest link we offer as a link; longer ones fall back to the file. See `linkFits`.
 * Kept at 2000 for now (SPEC §13 D7); the final value comes from real-browser tests (L19, #59).
 */
export const MAX_LINK_LENGTH = 2000;

/** File name suffix and media type of an exported file. */
export const SHARE_FILE_EXTENSION = '.mustrain.json';
export const SHARE_FILE_TYPE = 'application/json';

const shared = (e: SettingEntry): SharedEntry | undefined => {
  if (e.level === 'preset') return { id: e.id, level: 'preset', value: e.value };
  if (e.level === 'tool' && e.scope.tool !== undefined)
    return { id: e.id, level: 'tool', tool: e.scope.tool, value: e.value };
  return undefined;
};

/**
 * Payload of the current configuration: the modes and tool values of `toolIds` from `source`
 * (All tools, or a preset with its preset-level values), under `name`.
 */
export function buildPayload(
  settings: SettingsApi,
  input: { name: string; toolIds: readonly string[]; source: PresetSource },
): SharePayload {
  const { source, toolIds } = input;
  const all = source.kind === 'all';
  const entries = settings
    .entries()
    .filter((e) => {
      if (e.level === 'preset') return !all && e.scope.preset === source.id;
      if (e.level !== 'tool' || e.scope.tool === undefined) return false;
      if (!toolIds.includes(e.scope.tool)) return false;
      return all ? e.scope.preset === undefined : e.scope.preset === source.id;
    })
    .map(shared)
    .filter((e): e is SharedEntry => e !== undefined);
  return {
    app: SHARE_APP,
    v: SHARE_VERSION,
    ...currentStamp(),
    name: input.name,
    tools: [...toolIds],
    entries,
  };
}

/** Payload of a saved preset, with its modes read from `settings.entries({ preset })`. */
export function buildPresetPayload(settings: SettingsApi, preset: Preset): SharePayload {
  return buildPayload(settings, {
    name: preset.name,
    toolIds: preset.toolIds,
    source: { kind: 'preset', id: preset.id },
  });
}

export const payloadToFileText = (p: SharePayload) => JSON.stringify(p, null, 2);

/** Link and whether it is short enough to offer (otherwise offer the file). */
export async function makeLink(
  payload: SharePayload,
  baseUrl: string,
): Promise<{ link: string; fits: boolean }> {
  const link = await buildLink(payload, baseUrl);
  return { link, fits: link.length <= MAX_LINK_LENGTH };
}

/** Text of a link, fragment or file to the unvalidated payload. Throws `ShareError`. */
export async function readShareText(input: string): Promise<unknown> {
  const text = input.trim();
  if (text.startsWith('{')) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      throw new ShareError('format', 'Not valid JSON');
    }
  }
  const t = extractShareText(text);
  if (t === undefined) throw new ShareError('format', 'Not a share link or file');
  return decodePayload(t);
}

export interface CheckedShare {
  payload: SharePayload;
  preview: SharePreview;
}

export interface CheckOptions {
  /** Load a payload made by a newer settings version anyway (T27, SPEC §13 D8). */
  allowNewer?: boolean;
}

/**
 * Validate against this app: tool ids must be registered (`knownToolIds`), settings must be
 * registered, allowed at the level and valid. Anything else is dropped and counted.
 * The settings schema version is checked like for a settings file (T27): an older payload (also
 * one without a version) is migrated; a newer one throws `ShareError('newer')` unless
 * `allowNewer` is set, in which case unknown settings are dropped.
 */
export function checkPayload(
  raw: unknown,
  settings: SettingsApi,
  knownToolIds: readonly string[],
  options: CheckOptions = {},
): CheckedShare {
  if (raw === null || typeof raw !== 'object') throw new ShareError('format', 'Not a preset');
  const r = raw as Record<string, unknown>;
  if (r.app !== SHARE_APP) throw new ShareError('format', 'Not a Music Training preset');
  if (typeof r.v !== 'number' || !Number.isInteger(r.v) || r.v < 1)
    throw new ShareError('format', 'No version');
  if (r.v > SHARE_VERSION) throw new ShareError('version', 'Newer format');
  if (r.schemaVersion !== undefined && !isSchemaVersion(r.schemaVersion))
    throw new ShareError('format', 'Bad settings version');
  const fileSchema = (r.schemaVersion as number | undefined) ?? 0;
  const relation = compareSchema(fileSchema);
  if (relation === 'newer' && !options.allowNewer)
    throw new ShareError('newer', 'Made by a newer version');
  const name = typeof r.name === 'string' ? r.name.trim() : '';
  if (name === '' || !Array.isArray(r.tools) || !Array.isArray(r.entries))
    throw new ShareError('format', 'Missing fields');
  const rawTools = r.tools.filter((t): t is string => typeof t === 'string');
  const tools = [...new Set(rawTools.filter((t) => knownToolIds.includes(t)))];
  const unknownTools = [...new Set(rawTools.filter((t) => !knownToolIds.includes(t)))];
  if (tools.length === 0) throw new ShareError('empty', 'No known tools');

  const entries: SharedEntry[] = [];
  let skippedCount = 0;
  // Older payloads are migrated step by step (renamed, removed, converted values).
  const shaped = (r.entries as unknown[]).filter(
    (i): i is SharedEntry =>
      i !== null && typeof i === 'object' && typeof (i as { id?: unknown }).id === 'string',
  );
  skippedCount += (r.entries as unknown[]).length - shaped.length;
  const items = relation === 'older' ? migrateEntries(shaped, fileSchema) : shaped;
  for (const item of items) {
    const e = item as Partial<SharedEntry> | null;
    const def = e && typeof e.id === 'string' ? settings.getDef(e.id) : undefined;
    const ok =
      e !== null &&
      typeof e === 'object' &&
      def !== undefined &&
      (e.level === 'preset' || e.level === 'tool') &&
      def.levels.includes(e.level) &&
      isValidValue(def, e.value) &&
      (e.level === 'preset'
        ? e.tool === undefined
        : typeof e.tool === 'string' && tools.includes(e.tool));
    if (!ok) {
      skippedCount++;
      continue;
    }
    entries.push({
      id: e.id as string,
      level: e.level as SharedEntry['level'],
      ...(e.level === 'tool' ? { tool: e.tool as string } : {}),
      value: e.value as SharedEntry['value'],
    });
  }
  return {
    payload: {
      app: SHARE_APP,
      v: r.v,
      ...(relation === 'newer'
        ? { schemaVersion: fileSchema }
        : { schemaVersion: SETTINGS_SCHEMA_VERSION }),
      ...(typeof r.appVersion === 'string' && { appVersion: r.appVersion }),
      name,
      tools,
      entries,
    },
    preview: {
      name,
      tools,
      unknownTools,
      entryCount: entries.length,
      skippedCount,
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      ...(relation === 'older' && { upgradedFrom: fileSchema }),
      ...(relation === 'newer' && { newer: true }),
    },
  };
}

/** Read and validate text from a link, fragment or file. Throws `ShareError`. */
export async function previewShare(
  input: string,
  settings: SettingsApi,
  knownToolIds: readonly string[],
  options: CheckOptions = {},
): Promise<CheckedShare> {
  return checkPayload(await readShareText(input), settings, knownToolIds, options);
}

/** Add the checked payload as a new preset (never replaces one). */
export function applyShare(presets: PresetsApi, checked: CheckedShare, name?: string) {
  const { payload } = checked;
  return presets.importPreset({
    name: name?.trim() || payload.name,
    toolIds: payload.tools,
    entries: payload.entries.map((e) => ({
      id: e.id,
      level: e.level,
      scope: e.level === 'tool' ? { tool: e.tool as string } : {},
      value: e.value,
    })),
  });
}

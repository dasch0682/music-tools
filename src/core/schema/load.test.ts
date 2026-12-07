import { describe, expect, it } from 'vitest';
import { createSettingsEngine, type SettingDef, type SettingsApi } from '../settings';
import {
  NewerVersionError,
  SETTINGS_FILE_APP,
  SETTINGS_FILE_FORMAT,
  SettingsFileError,
  buildSettingsFile,
  parseSettingsFile,
  prepareLoad,
  settingsFileName,
  settingsFileText,
  type SettingsDoc,
} from './load';
import { APP_VERSION, SETTINGS_SCHEMA_VERSION, compareSchema } from './version';

const defs: SettingDef[] = [
  {
    id: 'core.theme',
    type: 'enum',
    default: 'system',
    levels: ['app', 'preset'],
    labelKey: 'x',
    options: [
      { value: 'system', labelKey: 'x' },
      { value: 'dark', labelKey: 'x' },
    ],
  },
  {
    id: 'tuner.a4',
    type: 'number',
    default: 440,
    levels: ['app', 'preset', 'tool', 'piece'],
    labelKey: 'x',
    min: 400,
    max: 480,
  },
];
function engine(): SettingsApi {
  const s = createSettingsEngine();
  defs.forEach((d) => s.register(d));
  return s;
}
const preset = (id: string, order = 0) => ({ id, name: id, toolIds: ['tuner'], order });
const doc = (over: Partial<SettingsDoc> = {}): SettingsDoc => ({
  schemaVersion: SETTINGS_SCHEMA_VERSION,
  appVersion: '9.9.9',
  entries: [],
  presets: [],
  ...over,
});

describe('settings schema version', () => {
  it('relates a payload version to the current one', () => {
    expect(compareSchema(0)).toBe('older');
    expect(compareSchema(SETTINGS_SCHEMA_VERSION)).toBe('same');
    expect(compareSchema(SETTINGS_SCHEMA_VERSION + 1)).toBe('newer');
  });
});

describe('settings file', () => {
  it('carries the settings schema version and the app version, settings and presets only', () => {
    const file = buildSettingsFile(
      { entries: [{ id: 'core.theme', level: 'app', scope: {}, value: 'dark' }], presets: [] },
      new Date('2026-12-07T10:00:00Z'),
    );
    expect(file).toMatchObject({
      app: SETTINGS_FILE_APP,
      format: SETTINGS_FILE_FORMAT,
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      createdAt: '2026-12-07T10:00:00.000Z',
    });
    expect(Object.keys(file).sort()).toEqual(
      ['app', 'appVersion', 'createdAt', 'entries', 'format', 'presets', 'schemaVersion'].sort(),
    );
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('names the file by date', () => {
    expect(settingsFileName(new Date('2026-12-07T10:00:00Z'))).toBe(
      'mustrain-settings-2026-12-07.mustrain-settings.json',
    );
  });

  it('round-trips through text', () => {
    const file = buildSettingsFile({
      entries: [{ id: 'core.theme', level: 'app', scope: {}, value: 'dark' }],
      presets: [preset('p1')],
    });
    const back = parseSettingsFile(settingsFileText(file));
    expect(back).toEqual({
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      appVersion: APP_VERSION,
      entries: file.entries,
      presets: file.presets,
    });
  });

  it('rejects text that is not a settings file', () => {
    const code = (text: string) => {
      try {
        parseSettingsFile(text);
      } catch (e) {
        return e instanceof SettingsFileError ? e.code : 'other';
      }
      return 'ok';
    };
    expect(code('nope')).toBe('format');
    expect(code('[]')).toBe('format');
    expect(code(JSON.stringify({ app: 'mustrain' }))).toBe('format');
    const ok = { app: SETTINGS_FILE_APP, format: 1, schemaVersion: 1, entries: [], presets: [] };
    expect(code(JSON.stringify(ok))).toBe('ok');
    expect(code(JSON.stringify({ ...ok, schemaVersion: undefined }))).toBe('format');
    expect(code(JSON.stringify({ ...ok, schemaVersion: -1 }))).toBe('format');
    expect(code(JSON.stringify({ ...ok, entries: 'x' }))).toBe('format');
    expect(code(JSON.stringify({ ...ok, format: 99 }))).toBe('format-version');
  });
});

describe('prepareLoad', () => {
  const entry = (id: string, value: unknown, level = 'app', scope = {}) => ({
    id,
    level,
    scope,
    value,
  });

  it('loads the same version as is, with no notice', () => {
    const load = prepareLoad(
      doc({ entries: [entry('core.theme', 'dark')], presets: [preset('p1')] }),
      engine(),
    );
    expect(load.relation).toBe('same');
    expect(load.notices).toEqual([]);
    expect(load.state.entries).toEqual([entry('core.theme', 'dark')]);
    expect(load.state.presets).toHaveLength(1);
  });

  it('migrates an older version and says "Upgraded from vX to vY"', () => {
    const load = prepareLoad(
      doc({ schemaVersion: 0, entries: [entry('core.theme', 'dark')] }),
      engine(),
    );
    expect(load.relation).toBe('older');
    expect(load.fromVersion).toBe(0);
    expect(load.toVersion).toBe(SETTINGS_SCHEMA_VERSION);
    expect(load.notices).toEqual([{ kind: 'upgraded', from: 0, to: SETTINGS_SCHEMA_VERSION }]);
    expect(load.state.entries).toHaveLength(1);
  });

  it('refuses a newer version unless told to load anyway', () => {
    const newer = doc({ schemaVersion: SETTINGS_SCHEMA_VERSION + 1, appVersion: '99.0.0' });
    const attempt = () => prepareLoad(newer, engine());
    expect(attempt).toThrow(NewerVersionError);
    try {
      attempt();
    } catch (e) {
      expect(e).toMatchObject({
        fileSchemaVersion: SETTINGS_SCHEMA_VERSION + 1,
        fileAppVersion: '99.0.0',
      });
    }
  });

  it('loads a newer version anyway: unknown settings ignored, warning shown', () => {
    const load = prepareLoad(
      doc({
        schemaVersion: SETTINGS_SCHEMA_VERSION + 1,
        entries: [
          entry('core.theme', 'dark'),
          entry('future.thing', 1),
          entry('core.theme', 'neon'),
        ],
      }),
      engine(),
      { allowNewer: true },
    );
    expect(load.relation).toBe('newer');
    expect(load.state.entries).toEqual([entry('core.theme', 'dark')]);
    expect(load.notices).toEqual([
      {
        kind: 'newer',
        fileVersion: SETTINGS_SCHEMA_VERSION + 1,
        appVersion: SETTINGS_SCHEMA_VERSION,
      },
      { kind: 'unknown-settings', count: 1 },
      { kind: 'invalid-values', count: 1 },
    ]);
  });

  it('drops values that are not allowed at their level or do not fit, and says how many', () => {
    const load = prepareLoad(
      doc({
        entries: [
          entry('core.theme', 'dark', 'tool', { tool: 'tuner' }),
          entry('tuner.a4', 9000),
          entry('tuner.a4', 'x'),
          entry('tuner.a4', 441),
          'junk',
          { id: 3 },
        ],
      }),
      engine(),
    );
    expect(load.state.entries).toEqual([entry('tuner.a4', 441)]);
    expect(load.notices).toEqual([{ kind: 'invalid-values', count: 5 }]);
  });

  it('ignores overrides for a piece the app does not have, with a notice', () => {
    const entries = [
      entry('tuner.a4', 432, 'piece', { piece: 'pc1' }),
      entry('tuner.a4', 433, 'piece', { piece: 'pc2' }),
      entry('tuner.a4', 434, 'piece', { piece: 'pc2' }),
    ];
    const none = prepareLoad(doc({ entries }), engine());
    expect(none.state.entries).toEqual([]);
    expect(none.notices).toEqual([{ kind: 'unknown-pieces', count: 3, pieceIds: ['pc1', 'pc2'] }]);
    const some = prepareLoad(doc({ entries }), engine(), { hasPiece: (id) => id === 'pc1' });
    expect(some.state.entries.map((e) => e.value)).toEqual([432]);
    expect(some.notices).toEqual([{ kind: 'unknown-pieces', count: 2, pieceIds: ['pc2'] }]);
  });

  it('maps piece overrides like app values when migrating', () => {
    const load = prepareLoad(
      doc({ schemaVersion: 0, entries: [entry('tuner.a4', 432, 'piece', { piece: 'pc1' })] }),
      engine(),
      { hasPiece: () => true },
    );
    expect(load.state.entries).toEqual([entry('tuner.a4', 432, 'piece', { piece: 'pc1' })]);
    expect(load.notices.map((n) => n.kind)).toEqual(['upgraded']);
  });

  it('drops values of a preset that is not in the file and repeated presets', () => {
    const load = prepareLoad(
      doc({
        entries: [
          entry('core.theme', 'dark', 'preset', { preset: 'p1' }),
          entry('core.theme', 'dark', 'preset', { preset: 'ghost' }),
        ],
        presets: [preset('p1', 5), preset('p1', 6), { id: 3 }],
      }),
      engine(),
    );
    expect(load.state.presets).toHaveLength(1);
    expect(load.state.presets[0]).toMatchObject({ id: 'p1', order: 0 });
    expect(load.state.entries).toHaveLength(1);
    expect(load.notices).toEqual([{ kind: 'invalid-values', count: 3 }]);
  });

  it('writes nothing', () => {
    const s = engine();
    prepareLoad(doc({ entries: [entry('core.theme', 'dark')] }), s);
    expect(s.entries()).toEqual([]);
  });
});

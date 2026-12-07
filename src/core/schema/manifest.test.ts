import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { createSettingsEngine, type SettingDef } from '../settings';
import { diffManifests, manifestOf, type Manifest } from './manifest';
import { SETTINGS_SCHEMA_VERSION } from './version';

const def = (over: Partial<SettingDef> = {}): SettingDef => ({
  id: 'a.x',
  type: 'number',
  default: 1,
  levels: ['app', 'preset'],
  labelKey: 'a.x',
  min: 0,
  max: 10,
  ...over,
});

describe('schema manifest', () => {
  it('lists id, type, default, levels, options and range, sorted by id', () => {
    const m = manifestOf([
      def({ id: 'b.y', levels: ['preset', 'app'] }),
      def({
        id: 'a.z',
        type: 'enum',
        default: 'u',
        options: [
          { value: 'u', labelKey: 'k' },
          { value: 'v', labelKey: 'k' },
        ],
      }),
    ]);
    expect(m.map((e) => e.id)).toEqual(['a.z', 'b.y']);
    expect(m[0]).toMatchObject({ options: ['u', 'v'] });
    expect(m[1]).toMatchObject({ levels: ['app', 'preset'], min: 0, max: 10 });
  });

  it('ignores labels: only what decides how a stored value is read counts', () => {
    expect(
      diffManifests(manifestOf([def()]), manifestOf([def({ labelKey: 'other.key' })])),
    ).toEqual({
      added: [],
      removed: [],
      reinterpreted: [],
    });
  });

  it('sees an added, a removed (or renamed) and every kind of reinterpreted setting', () => {
    const before = manifestOf([def()]);
    expect(diffManifests(before, manifestOf([def(), def({ id: 'a.new' })])).added).toEqual([
      'a.new',
    ]);
    expect(diffManifests(before, manifestOf([])).removed).toEqual(['a.x']);
    const renamed = diffManifests(before, manifestOf([def({ id: 'a.y' })]));
    expect(renamed).toMatchObject({ added: ['a.y'], removed: ['a.x'] });
    const changes: Partial<SettingDef>[] = [
      { type: 'string', default: 'x', min: undefined as never },
      { default: 2 },
      { levels: ['app'] },
      { min: 1 },
      { max: 11 },
      { type: 'enum', options: [{ value: 1, labelKey: 'k' }] },
    ];
    for (const change of changes) {
      expect(
        diffManifests(before, manifestOf([def(change)])).reinterpreted,
        JSON.stringify(change),
      ).toEqual(['a.x']);
    }
  });

  it('flags an app setting registered without a snapshot update (what CI relies on)', () => {
    const settings = createSettingsEngine();
    registerAppSettings(settings, createAppToolRegistry(), undefined);
    const snapshot = JSON.parse(
      readFileSync(
        join(import.meta.dirname, 'snapshots', `v${SETTINGS_SCHEMA_VERSION}.json`),
        'utf8',
      ),
    ) as Manifest;
    expect(diffManifests(snapshot, manifestOf(settings.listDefs()))).toEqual({
      added: [],
      removed: [],
      reinterpreted: [],
    });
    settings.register(def({ id: 'tuner.newThing' }));
    expect(diffManifests(snapshot, manifestOf(settings.listDefs())).added).toEqual([
      'tuner.newThing',
    ]);
  });

  it('covers the T26 data-space and per-file limits and the other core settings in version 1', () => {
    const snapshot = JSON.parse(
      readFileSync(join(import.meta.dirname, 'snapshots', 'v1.json'), 'utf8'),
    ) as Manifest;
    const ids = snapshot.map((e) => e.id);
    for (const id of [
      'core.storage.maxDataMb',
      'core.storage.maxFileMb',
      'core.theme',
      'core.textSize',
      'core.language',
      'core.language.extra',
      'core.language.setupDone',
      'core.defaultPreset',
      'core.toolMode',
      'core.wakeLock.timeoutMinutes',
      'core.handsfree.keyboard',
      'core.handsfree.pedal',
      'core.handsfree.pedalKeys',
      'core.handsfree.tapZone',
    ]) {
      expect(ids, id).toContain(id);
    }
  });
});

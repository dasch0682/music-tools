import { describe, expect, it } from 'vitest';
import sample from './samples/v9-before-panel-switches.json';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { createSettingsEngine, toStored, type SettingEntry } from '../settings';
import { previewShare } from '../sharing';
import { createStubStorage } from '../storage';
import { prepareLoad } from './load';
import { MIGRATIONS } from './migrations';
import { STORED_SCHEMA_ID, migrateStoredSettings } from './stored';
import { SETTINGS_SCHEMA_VERSION } from './version';

/** SPEC §13 D27 (T38): no visibility switch for Advanced settings panel controls (v10). */
const REMOVED = [
  'metronome.feature.accents',
  'metronome.feature.countIn',
  'metronome.feature.silent',
  'metronome.feature.sound',
  'metronome.feature.subdivisions',
  'tuner.feature.reference',
  'tuner.feature.sensitivity',
];

function live() {
  const settings = createSettingsEngine();
  registerAppSettings(settings, createAppToolRegistry());
  return settings;
}
const entries = sample.entries as SettingEntry[];
const keptEntries = entries.filter((e) => !REMOVED.includes(e.id));

describe('panel visibility switches removed (D27)', () => {
  it('the tools declare no such feature and the 7 settings are not registered', () => {
    const registry = createAppToolRegistry();
    const ids = (tool: string) => registry.get(tool)?.features.map((f) => f.id);
    expect(ids('tuner')).toEqual(['note', 'needle', 'strings', 'cents']);
    expect(ids('metronome')).toEqual(['tempo', 'tap', 'meter']);
    const settings = live();
    for (const id of REMOVED) expect(settings.getDef(id), id).toBeUndefined();
  });

  it('schema version 10, with a step that removes the 7 ids', () => {
    expect(SETTINGS_SCHEMA_VERSION).toBeGreaterThanOrEqual(10);
    const step = MIGRATIONS.find((s) => s.from === 9);
    expect(step?.to).toBe(10);
    expect(step?.summary).toBeTruthy();
    expect([...(step?.removed ?? [])].sort()).toEqual(REMOVED);
  });

  it('loads a v9 file: switches gone, every other value kept, upgrade notice', () => {
    // The sample sets each switch to false at app, preset and tool level.
    for (const id of REMOVED) {
      const levels = entries.filter((e) => e.id === id && e.value === false).map((e) => e.level);
      expect(new Set(levels), id).toEqual(new Set(['app', 'preset', 'tool']));
    }
    const load = prepareLoad(sample, live());
    expect(load.notices).toEqual([{ kind: 'upgraded', from: 9, to: SETTINGS_SCHEMA_VERSION }]);
    expect(load.state.entries).toHaveLength(keptEntries.length);
    expect(load.state.entries).toEqual(expect.arrayContaining(keptEntries));
  });

  it('migrates settings stored on the device at v9', async () => {
    const st = createStubStorage();
    await st.put('settings', { id: STORED_SCHEMA_ID, schemaVersion: 9 } as never);
    for (const e of entries) await st.put('settings', toStored(e));
    expect(await migrateStoredSettings(st)).toBe(9);
    const ids = (await st.list('settings')).map((i) => i.id).sort();
    expect(ids).toEqual([STORED_SCHEMA_ID, ...keptEntries.map((e) => toStored(e).id)].sort());
  });

  it('migrates a share link made at v9 the same way', async () => {
    const link = {
      app: 'mustrain',
      v: 1,
      schemaVersion: 9,
      name: 'Old',
      tools: ['tuner', 'metronome'],
      entries: [
        ...REMOVED.flatMap((id) => [
          { id, level: 'preset', value: false },
          { id, level: 'tool', tool: id.split('.')[0], value: false },
        ]),
        { id: 'tuner.sensitivity', level: 'tool', tool: 'tuner', value: 70 },
      ],
    };
    const { preview, payload } = await previewShare(JSON.stringify(link), live(), link.tools);
    expect(preview).toMatchObject({
      upgradedFrom: 9,
      schemaVersion: SETTINGS_SCHEMA_VERSION,
      skippedCount: 0,
    });
    expect(payload.entries.map((e) => e.id)).toEqual(['tuner.sensitivity']);
  });
});

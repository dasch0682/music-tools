import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { a4Setting, noteNamingSetting, transpositionSetting } from '../../core/music';
import { prepareLoad } from '../../core/schema';
import { createSettingsEngine } from '../../core/settings';
import { featureSettingId } from '../../core/tools';
import {
  THRESHOLD_DB_AT_0,
  THRESHOLD_DB_AT_100,
  sensitivitySetting,
  thresholdDbFor,
} from './settings';

function appSettings() {
  const settings = createSettingsEngine();
  registerAppSettings(settings, createAppToolRegistry(), undefined);
  return settings;
}
const tuner = { tool: 'tuner' };
const inPreset = { preset: 'p1', tool: 'tuner' };

describe('tuner settings through the cascade', () => {
  it('registers the shared A4/transposition/naming, sensitivity and feature settings with defaults', () => {
    const s = appSettings();
    expect(s.get(a4Setting, tuner)).toBe(440);
    expect(s.get(transpositionSetting, tuner)).toBe('concert');
    expect(s.get(noteNamingSetting, tuner)).toBe('auto');
    expect(s.get(sensitivitySetting, tuner)).toBe(50);
    for (const f of ['note', 'needle', 'cents', 'sensitivity', 'reference']) {
      expect(s.get(featureSettingId('tuner', f), tuner)).toBe(true);
    }
  });

  it('A4 and transposition resolve app → preset → tool', async () => {
    const s = appSettings();
    await s.set(a4Setting, 'app', 442);
    expect(s.get(a4Setting, inPreset)).toBe(442);
    await s.set(a4Setting, 'preset', 415, { preset: 'p1' });
    expect(s.get(a4Setting, inPreset)).toBe(415);
    expect(s.get(a4Setting, tuner)).toBe(442); // All tools: no preset layer
    await s.set(a4Setting, 'tool', 432, inPreset);
    expect(s.get(a4Setting, inPreset)).toBe(432);
    await s.set(transpositionSetting, 'app', 'Bb');
    expect(s.get(transpositionSetting, inPreset)).toBe('Bb');
    await s.set(transpositionSetting, 'tool', 'F', tuner);
    expect(s.get(transpositionSetting, tuner)).toBe('F');
    expect(() => s.set(a4Setting, 'app', 500)).toThrow();
  });

  it('sensitivity resolves through the cascade and sets the noise threshold', async () => {
    const s = appSettings();
    await s.set(sensitivitySetting, 'app', 80);
    await s.set(sensitivitySetting, 'tool', 20, tuner);
    expect(s.get(sensitivitySetting, tuner)).toBe(20);
    expect(s.get(sensitivitySetting, inPreset)).toBe(80);
    expect(thresholdDbFor(0)).toBe(THRESHOLD_DB_AT_0);
    expect(thresholdDbFor(100)).toBe(THRESHOLD_DB_AT_100);
    expect(thresholdDbFor(50)).toBe(-50);
    expect(thresholdDbFor(200)).toBe(THRESHOLD_DB_AT_100);
    expect(thresholdDbFor(Number.NaN)).toBe(-50);
  });

  it('an old (schema v1) settings file loads and the new settings read as their defaults', () => {
    const doc = JSON.parse(
      readFileSync(
        join(import.meta.dirname, '../../core/schema/samples/v1-before-tuner.json'),
        'utf8',
      ),
    ) as { schemaVersion: number; entries: unknown[]; presets: unknown[] };
    const s = appSettings();
    const prepared = prepareLoad(doc, s);
    expect(prepared.notices.some((n) => n.kind === 'upgraded')).toBe(true);
    s.reload(prepared.state.entries);
    expect(s.get(a4Setting, inPreset)).toBe(440);
    expect(s.get(sensitivitySetting, inPreset)).toBe(50);
    expect(s.get('core.theme')).toBe('light');
  });
});

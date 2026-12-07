import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { createSettingsEngine } from '../../core/settings';
import { featureSettingId } from '../../core/tools';
import {
  accentsSetting,
  beatsSetting,
  countInSetting,
  tempoSetting,
  unitSetting,
} from './settings';

function appSettings() {
  const settings = createSettingsEngine();
  registerAppSettings(settings, createAppToolRegistry(), undefined);
  return settings;
}
const tool = { tool: 'metronome' };
const inPreset = { preset: 'p1', tool: 'metronome' };

describe('metronome settings through the cascade', () => {
  it('registers tempo, meter, accents, count-in and features with defaults', () => {
    const s = appSettings();
    expect(s.get(tempoSetting, tool)).toBe(120);
    expect(s.get(beatsSetting, tool)).toBe(4);
    expect(s.get(unitSetting, tool)).toBe(4);
    expect(s.get(accentsSetting, tool)).toEqual([]);
    expect(s.get(countInSetting, tool)).toBe(0);
    for (const f of ['tempo', 'tap', 'meter', 'accents', 'countIn']) {
      expect(s.get(featureSettingId('metronome', f), tool)).toBe(true);
    }
  });

  it('resolves app → preset → tool', async () => {
    const s = appSettings();
    await s.set(tempoSetting, 'app', 90, {});
    expect(s.get(tempoSetting, inPreset)).toBe(90);
    await s.set(tempoSetting, 'preset', 100, { preset: 'p1' });
    expect(s.get(tempoSetting, inPreset)).toBe(100);
    await s.set(tempoSetting, 'tool', 140, inPreset);
    expect(s.get(tempoSetting, inPreset)).toBe(140);
    expect(s.get(tempoSetting, tool)).toBe(90);
    await s.set(accentsSetting, 'tool', ['loud', 'off', 'soft'], inPreset);
    expect(s.get(accentsSetting, inPreset)).toEqual(['loud', 'off', 'soft']);
    await s.set(beatsSetting, 'tool', 7, inPreset);
    await s.set(unitSetting, 'tool', 8, inPreset);
    expect([s.get(beatsSetting, inPreset), s.get(unitSetting, inPreset)]).toEqual([7, 8]);
  });

  it('refuses values out of range', () => {
    const s = appSettings();
    expect(() => s.set(tempoSetting, 'tool', 5, tool)).toThrow();
    expect(() => s.set(beatsSetting, 'tool', 17, tool)).toThrow();
    expect(() => s.set(unitSetting, 'tool', 3, tool)).toThrow();
    expect(() => s.set(countInSetting, 'tool', 9, tool)).toThrow();
  });
});

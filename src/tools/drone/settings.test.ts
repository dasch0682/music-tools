import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { a4Setting, temperamentSetting } from '../../core/music';
import { createSettingsEngine } from '../../core/settings';
import { featureSettingId } from '../../core/tools';
import {
  fadeInSetting,
  fadeOutSetting,
  noteSetting,
  octaveSetting,
  soundSetting,
  volumeSetting,
} from './settings';

function appSettings() {
  const settings = createSettingsEngine();
  registerAppSettings(settings, createAppToolRegistry(), undefined);
  return settings;
}
const tool = { tool: 'drone' };
const inPreset = { preset: 'p1', tool: 'drone' };

describe('drone settings through the cascade', () => {
  it('registers note, octave, sound, volume, fades, temperament and features with defaults', () => {
    const s = appSettings();
    expect(s.get(noteSetting, tool)).toBe(9);
    expect(s.get(octaveSetting, tool)).toBe(3);
    expect(s.get(soundSetting, tool)).toBe('organ');
    expect(s.get(volumeSetting, tool)).toBe(60);
    expect(s.get(fadeInSetting, tool)).toBe(0.5);
    expect(s.get(fadeOutSetting, tool)).toBe(0.5);
    expect(s.get(temperamentSetting, tool)).toBe('equal');
    for (const f of ['note', 'sound', 'volume', 'fade', 'reference']) {
      expect(s.get(featureSettingId('drone', f), tool)).toBe(true);
    }
  });

  it('resolves app → preset → tool', async () => {
    const s = appSettings();
    await s.set(soundSetting, 'app', 'reed', {});
    expect(s.get(soundSetting, inPreset)).toBe('reed');
    await s.set(soundSetting, 'preset', 'strings', { preset: 'p1' });
    expect(s.get(soundSetting, inPreset)).toBe('strings');
    await s.set(soundSetting, 'tool', 'sine', inPreset);
    expect(s.get(soundSetting, inPreset)).toBe('sine');
    expect(s.get(soundSetting, tool)).toBe('reed');
    await s.set(volumeSetting, 'tool', 20, inPreset);
    await s.set(fadeInSetting, 'tool', 2.5, inPreset);
    await s.set(fadeOutSetting, 'preset', 4, { preset: 'p1' });
    expect(s.get(volumeSetting, inPreset)).toBe(20);
    expect(s.get(fadeInSetting, inPreset)).toBe(2.5);
    expect(s.get(fadeOutSetting, inPreset)).toBe(4);
  });

  it('reads the shared A4 and temperament for the drone', async () => {
    const s = appSettings();
    await s.set(a4Setting, 'app', 442, {});
    await s.set(temperamentSetting, 'app', 'equal', {});
    expect(s.get(a4Setting, tool)).toBe(442);
    expect(s.get(temperamentSetting, tool)).toBe('equal');
    await s.set(a4Setting, 'tool', 415, inPreset);
    expect(s.get(a4Setting, inPreset)).toBe(415);
  });

  it('rejects values out of range', () => {
    const s = appSettings();
    expect(() => s.set(volumeSetting, 'app', 101, {})).toThrow();
    expect(() => s.set(soundSetting, 'app', 'flute' as never, {})).toThrow();
    expect(() => s.set(fadeInSetting, 'app', 11, {})).toThrow();
  });
});

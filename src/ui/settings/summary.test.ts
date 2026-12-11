import { describe, expect, it } from 'vitest';
import { registerAppSettings } from '../../appSettings';
import { createAppToolRegistry } from '../../appTools';
import { allTables, createTranslate } from '../../core/i18n';
import { APP_VERSION } from '../../core/schema/version';
import { createSettingsEngine } from '../../core/settings';
import { createStubStorage } from '../../core/storage';
import { corePickers } from './pickers';
import { drawerSummary } from './summary';

const t = createTranslate(() => 'en', allTables);
const pickers = corePickers({ presets: [{ id: 'p1', name: 'Guitar' }], t });

function setup() {
  const settings = createSettingsEngine();
  registerAppSettings(settings, createAppToolRegistry());
  return settings;
}

describe('home row summaries (SPEC §13 D23)', () => {
  it('shows current values', () => {
    const input = { settings: setup(), t, pickers };
    expect(drawerSummary('metronome', input)).toBe('120 BPM · 4/4 · Beep');
    expect(drawerSummary('display', input)).toBe('Follow system · Standard · Sleep 10 min');
    expect(drawerSummary('tuner', input)).toBe('Chromatic (all notes) · Sensitivity 50');
    expect(drawerSummary('drone', input)).toBe('Organ · Volume 60');
    expect(drawerSummary('recorder', input)).toBe('Elements shown: 4/4');
    expect(drawerSummary('music', input)).toContain('A4 440 Hz');
    expect(drawerSummary('handsfree', input)).toBe('Keyboard on · Pedal on · Tap zone off');
    expect(drawerSummary('language', input)).toBe('English · No default preset');
    expect(drawerSummary('help', input)).toBe(`Version ${APP_VERSION}`);
  });

  it('follows the scope of the current view', async () => {
    const settings = setup();
    await settings.set<number>('metronome.tempo', 'tool', 90, { preset: 'p1', tool: 'metronome' });
    await settings.set<string>('core.theme', 'preset', 'dark', { preset: 'p1' });
    await settings.set<string>('core.defaultPreset', 'app', 'p1');
    const input = { settings, t, pickers };
    expect(drawerSummary('metronome', { ...input, preset: 'p1' })).toMatch(/^90 BPM/);
    expect(drawerSummary('metronome', input)).toMatch(/^120 BPM/);
    expect(drawerSummary('display', { ...input, preset: 'p1' })).toMatch(/^Dark/);
    expect(drawerSummary('language', input)).toBe('English · Starts with Guitar');
  });

  it('storage: used and limit in MB', async () => {
    const storage = createStubStorage();
    const space = await storage.dataSpace();
    const text = drawerSummary('storage', { settings: setup(), t, space });
    expect(text).toMatch(/^0\.0 of [\d.]+ MB used$/);
  });
});

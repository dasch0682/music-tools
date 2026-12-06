import { describe, expect, it, vi } from 'vitest';
import { createSettingsEngine } from '../settings';
import { createToolFeatures, featureSetting, featureSettingId, registerToolFeatures } from './features';
import type { ToolDefinition, ToolFeature } from './types';

const tool: ToolDefinition = {
  id: 'tuner',
  nameKey: 'tuner.name',
  icon: (() => {}) as never,
  features: [
    { id: 'note', labelKey: 'tuner.f.note', level: 'basic' },
    { id: 'cents', labelKey: 'tuner.f.cents', level: 'advanced' },
  ],
  settings: [],
  component: (() => {}) as never,
};

function setup() {
  const settings = createSettingsEngine();
  registerToolFeatures(settings, tool);
  return settings;
}

describe('feature visibility (T11)', () => {
  it('declares one boolean setting per feature, id <toolId>.feature.<id>, shown by default', () => {
    const def = featureSetting(tool, tool.features[0] as ToolFeature);
    expect(def.id).toBe('tuner.feature.note');
    expect(featureSettingId('tuner', 'cents')).toBe('tuner.feature.cents');
    expect(def.default).toBe(true);
    expect(def.labelKey).toBe('tuner.f.note');
    const settings = setup();
    expect(settings.getDef('tuner.feature.cents')).toBeDefined();
    expect(() => registerToolFeatures(settings, tool)).not.toThrow();
  });

  it('splits visible features into basic and advanced (More)', () => {
    const f = createToolFeatures(setup(), tool, { tool: 'tuner' });
    expect(f.visibleBasic().map((x) => x.id)).toEqual(['note']);
    expect(f.visibleAdvanced().map((x) => x.id)).toEqual(['cents']);
  });

  it('shows everything without a settings engine; unknown ids are not visible', () => {
    const f = createToolFeatures(undefined, tool, {});
    expect(f.isVisible('cents')).toBe(true);
    expect(f.isVisible('nope')).toBe(false);
  });

  it('hides a feature at app level, for every tool scope and preset', async () => {
    const settings = setup();
    await settings.set('tuner.feature.cents', 'app', false);
    expect(createToolFeatures(settings, tool, { tool: 'tuner' }).isVisible('cents')).toBe(false);
    expect(
      createToolFeatures(settings, tool, { preset: 'p1', tool: 'tuner' }).visibleAdvanced(),
    ).toEqual([]);
  });

  it('hides a feature in All tools only (tool level without a preset)', async () => {
    const settings = setup();
    await settings.set('tuner.feature.note', 'tool', false, { tool: 'tuner' });
    expect(createToolFeatures(settings, tool, { tool: 'tuner' }).isVisible('note')).toBe(false);
    expect(
      createToolFeatures(settings, tool, { preset: 'p1', tool: 'tuner' }).isVisible('note'),
    ).toBe(true);
  });

  it('hides a feature in one preset and lets a tool value override the app value', async () => {
    const settings = setup();
    await settings.set('tuner.feature.cents', 'preset', false, { preset: 'p1' });
    expect(
      createToolFeatures(settings, tool, { preset: 'p1', tool: 'tuner' }).isVisible('cents'),
    ).toBe(false);
    expect(
      createToolFeatures(settings, tool, { preset: 'p2', tool: 'tuner' }).isVisible('cents'),
    ).toBe(true);
    await settings.set('tuner.feature.cents', 'tool', true, { preset: 'p1', tool: 'tuner' });
    expect(
      createToolFeatures(settings, tool, { preset: 'p1', tool: 'tuner' }).isVisible('cents'),
    ).toBe(true);
  });

  it('notifies on change but not at subscribe time', async () => {
    const settings = setup();
    const f = createToolFeatures(settings, tool, { tool: 'tuner' });
    const fn = vi.fn();
    const off = f.subscribe(fn);
    expect(fn).not.toHaveBeenCalled();
    await settings.set('tuner.feature.cents', 'app', false);
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    await settings.set('tuner.feature.cents', 'app', true);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

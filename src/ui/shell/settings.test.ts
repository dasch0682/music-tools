import { describe, expect, it } from 'vitest';
import { createStubSettings } from '../../core/settings';
import { defaultPreset } from './settings';

describe('core.defaultPreset', () => {
  it('is empty by default and resolves from the app level', async () => {
    const settings = createStubSettings();
    settings.register(defaultPreset);
    expect(settings.get(defaultPreset)).toBe('');
    await settings.set(defaultPreset, 'app', 'p1');
    expect(settings.get(defaultPreset)).toBe('p1');
    expect(settings.source(defaultPreset)).toBe('app');
  });
});

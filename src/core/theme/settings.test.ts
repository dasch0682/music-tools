import { describe, expect, it } from 'vitest';
import { createStubSettings } from '../settings';
import { textSize, theme } from './settings';
import { applyAppearance, textScalePercent, themeAttribute } from './apply';

describe('core.theme (cascade)', () => {
  it('defaults to follow system and standard size', () => {
    const settings = createStubSettings();
    settings.register(theme);
    settings.register(textSize);
    expect(settings.get(theme)).toBe('system');
    expect(settings.get(textSize)).toBe('standard');
    expect(settings.source(theme)).toBe('default');
  });

  it('resolves the preset value over the app value, and app over default', async () => {
    const settings = createStubSettings();
    settings.register(theme);
    await settings.set(theme, 'app', 'dark');
    expect(settings.get(theme, { preset: 'p1' })).toBe('dark');
    await settings.set(theme, 'preset', 'light', { preset: 'p1' });
    expect(settings.get(theme, { preset: 'p1' })).toBe('light');
    expect(settings.source(theme, { preset: 'p1' })).toBe('preset');
    expect(settings.get(theme)).toBe('dark');
  });

  it('text size follows the same cascade', async () => {
    const settings = createStubSettings();
    settings.register(textSize);
    await settings.setForAll(textSize, 'app', 'large');
    expect(settings.get(textSize, { preset: 'p1' })).toBe('large');
    await settings.set(textSize, 'preset', 'xlarge', { preset: 'p1' });
    expect(settings.get(textSize, { preset: 'p1' })).toBe('xlarge');
    expect(settings.get(textSize)).toBe('large');
  });

  it('rejects a level the setting does not allow (tool level)', async () => {
    const settings = createStubSettings();
    settings.register(theme);
    await expect(
      Promise.resolve().then(() => settings.set(theme, 'tool', 'dark', { tool: 'x' })),
    ).rejects.toThrow();
  });
});

describe('appearance', () => {
  it('maps the theme choice to the data-theme attribute; system removes it', () => {
    expect(themeAttribute('system')).toBeUndefined();
    expect(themeAttribute('light')).toBe('light');
    expect(themeAttribute('dark')).toBe('dark');
  });

  it('scales the text size steps upwards', () => {
    expect(textScalePercent('standard')).toBe(100);
    expect(textScalePercent('large')).toBeGreaterThan(textScalePercent('standard'));
    expect(textScalePercent('xlarge')).toBeGreaterThan(textScalePercent('large'));
  });

  it('writes the attribute and font size onto the root element', () => {
    const root = document.createElement('html');
    applyAppearance(root, 'dark', 'large');
    expect(root.dataset.theme).toBe('dark');
    expect(root.style.fontSize).toBe('125%');
    applyAppearance(root, 'system', 'standard');
    expect(root.dataset.theme).toBeUndefined();
    expect(root.style.fontSize).toBe('100%');
  });
});

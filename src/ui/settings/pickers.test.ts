import { describe, expect, it } from 'vitest';
import { allTables, createTranslate, language } from '../../core/i18n';
import { corePickers, pickerAllows } from './pickers';

const t = createTranslate(() => 'en', allTables);
const presets = [
  { id: 'p1', name: 'Guitar' },
  { id: 'p2', name: 'Band' },
];

describe('core pickers (SPEC §13 D6, D16)', () => {
  it('enabled languages: several, named in their own language, default marked in core.language', () => {
    const p = corePickers({ presets, t })['core.language.enabled'];
    expect(p?.multiple).toBe(true);
    expect(p?.options).toEqual([
      { value: 'en', label: 'English' },
      { value: 'es', label: 'Español' },
      { value: 'fr', label: 'Français' },
    ]);
    expect(p?.marker?.setting).toBe(language);
    expect(t(p?.marker?.labelKey ?? '')).toBe('Default');
  });

  it('no separate picker for the default language or additional languages', () => {
    const pickers = corePickers({ presets, t });
    expect(Object.keys(pickers).sort()).toEqual(['core.defaultPreset', 'core.language.enabled']);
  });

  it('default preset: none, then the presets by name', () => {
    const p = corePickers({ presets, t })['core.defaultPreset'];
    expect(p?.options).toEqual([
      { value: '', label: 'None (show the launch screen)' },
      { value: 'p1', label: 'Guitar' },
      { value: 'p2', label: 'Band' },
    ]);
  });

  it('allows only listed values', () => {
    const pickers = corePickers({ presets, t });
    const single = pickers['core.defaultPreset'];
    const multi = pickers['core.language.enabled'];
    if (!single || !multi) throw new Error('missing picker');
    expect(pickerAllows(single, 'p1')).toBe(true);
    expect(pickerAllows(single, 'gone')).toBe(false);
    expect(pickerAllows(multi, ['fr', 'en'])).toBe(true);
    expect(pickerAllows(multi, ['xx'])).toBe(false);
    expect(pickerAllows(multi, 'fr')).toBe(false);
  });
});

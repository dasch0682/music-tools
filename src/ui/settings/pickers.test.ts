import { describe, expect, it } from 'vitest';
import { allTables, createTranslate } from '../../core/i18n';
import { corePickers, pickerAllows } from './pickers';

const t = createTranslate(() => 'en', allTables);
const presets = [
  { id: 'p1', name: 'Guitar' },
  { id: 'p2', name: 'Band' },
];

describe('core pickers (SPEC §13 D6)', () => {
  it('language: the three app languages, named in their own language', () => {
    const p = corePickers({ presets, language: 'en', t })['core.language'];
    expect(p?.multiple).toBeFalsy();
    expect(p?.options).toEqual([
      { value: 'en', label: 'English' },
      { value: 'es', label: 'Español' },
      { value: 'fr', label: 'Français' },
    ]);
  });

  it('additional languages: several, without the default language', () => {
    const p = corePickers({ presets, language: 'es', t })['core.language.extra'];
    expect(p?.multiple).toBe(true);
    expect(p?.options.map((o) => o.value)).toEqual(['en', 'fr']);
  });

  it('default preset: none, then the presets by name', () => {
    const p = corePickers({ presets, language: 'en', t })['core.defaultPreset'];
    expect(p?.options).toEqual([
      { value: '', label: 'None (show the launch screen)' },
      { value: 'p1', label: 'Guitar' },
      { value: 'p2', label: 'Band' },
    ]);
  });

  it('allows only listed values', () => {
    const pickers = corePickers({ presets, language: 'en', t });
    const single = pickers['core.defaultPreset'];
    const multi = pickers['core.language.extra'];
    if (!single || !multi) throw new Error('missing picker');
    expect(pickerAllows(single, 'p1')).toBe(true);
    expect(pickerAllows(single, 'gone')).toBe(false);
    expect(pickerAllows(multi, ['fr'])).toBe(true);
    expect(pickerAllows(multi, ['en'])).toBe(false);
    expect(pickerAllows(multi, 'fr')).toBe(false);
  });
});

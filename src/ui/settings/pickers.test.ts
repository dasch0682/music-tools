import { describe, expect, it } from 'vitest';
import { allTables, createTranslate, language } from '../../core/i18n';
import { corePickers, pickerAllows } from './pickers';

const t = createTranslate(() => 'en', allTables);

describe('core pickers (SPEC §13 D6, D16)', () => {
  it('enabled languages: several, named in their own language, default marked in core.language', () => {
    const p = corePickers()['core.language.enabled'];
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
    const pickers = corePickers();
    expect(Object.keys(pickers).sort()).toEqual(['core.language.enabled']);
  });

  it('allows only listed values', () => {
    const pickers = corePickers();
    const multi = pickers['core.language.enabled'];
    if (!multi) throw new Error('missing picker');
    expect(pickerAllows(multi, ['fr', 'en'])).toBe(true);
    expect(pickerAllows(multi, ['xx'])).toBe(false);
    expect(pickerAllows(multi, 'fr')).toBe(false);
  });
});

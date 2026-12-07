import { describe, expect, it } from 'vitest';
import { allTables, createTranslate, enabledLanguages, translate } from '.';

describe('translate', () => {
  const tables = { en: { a: 'Hello {name}', b: 'Only EN' }, fr: { a: 'Bonjour {name}' } };

  it('looks up by language, falls back to EN, then to the key', () => {
    expect(translate(tables, 'fr', 'a', { name: 'Ana' })).toBe('Bonjour Ana');
    expect(translate(tables, 'fr', 'b')).toBe('Only EN');
    expect(translate(tables, 'xx', 'a', { name: 'Bo' })).toBe('Hello Bo');
    expect(translate(tables, 'en', 'missing')).toBe('missing');
  });
  it('keeps unknown placeholders and follows the current language', () => {
    let lang = 'en';
    const t = createTranslate(() => lang, tables);
    expect(t('a')).toBe('Hello {name}');
    lang = 'fr';
    expect(t('a', { name: 'X' })).toBe('Bonjour X');
  });
  it('merges every key file into EN, ES and FR tables', () => {
    for (const code of ['en', 'es', 'fr']) {
      expect(allTables[code]?.['shell.launch.allTools']).toBeTruthy();
      expect(allTables[code]?.['core.pwa.update.later']).toBeTruthy();
      expect(allTables[code]?.['language.firstLaunch.next']).toBeTruthy();
    }
    expect(allTables['fr']?.['shell.launch.toolCount']).toBe('{count} outils');
  });
});

describe('enabledLanguages', () => {
  it('keeps the stored order, drops unknown and duplicates, always includes the default (D16)', () => {
    expect(enabledLanguages('fr', ['es', 'fr', 'xx'])).toEqual(['es', 'fr']);
    expect(enabledLanguages('en', [])).toEqual(['en']);
    expect(enabledLanguages('es', ['fr', 'en'])).toEqual(['es', 'fr', 'en']);
    expect(enabledLanguages('zz', ['fr'])).toEqual(['en', 'fr']);
    expect(enabledLanguages('en', ['fr', 'fr', 'en'])).toEqual(['fr', 'en']);
  });
});

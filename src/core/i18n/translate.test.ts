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
    expect(allTables['fr']?.['shell.launch.toolCount.other']).toBe('{count} outils');
  });
});

describe('translate with plural forms (D26)', () => {
  const forms = { 'n.one': '{count} one', 'n.other': '{count} other', plain: '{count} plain' };
  const tables = { en: forms, es: forms, fr: forms };

  // CLDR categories from Intl.PluralRules; ES and FR put 1000000 in "many" (no .many here).
  it.each([
    ['en', 0, 'other'],
    ['en', 1, 'one'],
    ['en', 2, 'other'],
    ['en', 1000000, 'other'],
    ['es', 0, 'other'],
    ['es', 1, 'one'],
    ['es', 2, 'other'],
    ['es', 1000000, 'other'],
    ['fr', 0, 'one'],
    ['fr', 1, 'one'],
    ['fr', 2, 'other'],
    ['fr', 1000000, 'other'],
  ])('%s %i picks .%s', (lang, count, form) => {
    expect(translate(tables, lang, 'n', { count })).toBe(`${count} ${form}`);
  });

  it('uses .many when present, falls back to .other when missing', () => {
    const many = { fr: { ...forms, 'n.many': '{count} many' } };
    expect(new Intl.PluralRules('fr').select(1000000)).toBe('many');
    expect(translate(many, 'fr', 'n', { count: 1000000 })).toBe('1000000 many');
    expect(translate(tables, 'fr', 'n', { count: 1000000 })).toBe('1000000 other');
  });
  it('leaves a key without plural forms as before', () => {
    expect(translate(tables, 'fr', 'plain', { count: 1 })).toBe('1 plain');
    expect(translate(tables, 'fr', 'missing', { count: 1 })).toBe('missing');
  });
  it('uses the EN rules for a text that falls back to EN', () => {
    expect(translate({ en: forms, fr: {} }, 'fr', 'n', { count: 0 })).toBe('0 other');
  });
  it('reads right in the app tables', () => {
    expect(translate(allTables, 'fr', 'sharing.import.values', { count: 1 })).toBe(
      '1 valeur sera importée.',
    );
    expect(translate(allTables, 'es', 'metronome.countIn.bars', { count: 2 })).toBe('2 compases');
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

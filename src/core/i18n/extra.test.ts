import { describe, expect, it } from 'vitest';
import { createSettingsEngine, type SettingDef } from '../settings';
import { keepDefaultOutOfExtra } from './extra';
import { extraLanguages, language } from './settings';

function setup(entries: { language?: string; extra?: string[] } = {}) {
  const s = createSettingsEngine({
    entries: [
      ...(entries.language
        ? [{ id: language.id, level: 'app' as const, scope: {}, value: entries.language }]
        : []),
      ...(entries.extra
        ? [{ id: extraLanguages.id, level: 'app' as const, scope: {}, value: entries.extra }]
        : []),
    ],
  });
  s.register(language as SettingDef);
  s.register(extraLanguages as SettingDef);
  return s;
}

describe('default language is never an additional language (SPEC §13 D15)', () => {
  it('removes the new default language from the additional languages', async () => {
    const s = setup({ language: 'en', extra: ['es', 'fr'] });
    keepDefaultOutOfExtra(s);
    await s.set(language, 'app', 'fr');
    expect(s.get(extraLanguages)).toEqual(['es']);
    expect(s.get(language)).toBe('fr');
  });

  it('leaves the list alone when the new default is not in it', async () => {
    const s = setup({ language: 'en', extra: ['es'] });
    keepDefaultOutOfExtra(s);
    await s.set(language, 'app', 'fr');
    expect(s.get(extraLanguages)).toEqual(['es']);
    expect(s.source(extraLanguages)).toBe('app');
  });

  it('cleans a stale stored list at once', () => {
    const s = setup({ language: 'es', extra: ['es', 'fr'] });
    keepDefaultOutOfExtra(s);
    expect(s.get(extraLanguages)).toEqual(['fr']);
  });

  it('also when the list itself is changed to include the default', async () => {
    const s = setup({ language: 'en' });
    keepDefaultOutOfExtra(s);
    await s.set(extraLanguages, 'app', ['en', 'fr']);
    expect(s.get(extraLanguages)).toEqual(['fr']);
  });

  it('stops after unsubscribe', async () => {
    const s = setup({ language: 'en', extra: ['fr'] });
    const off = keepDefaultOutOfExtra(s);
    off();
    await s.set(language, 'app', 'fr');
    expect(s.get(extraLanguages)).toEqual(['fr']);
  });
});

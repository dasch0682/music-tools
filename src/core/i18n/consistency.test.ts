import { describe, expect, it } from 'vitest';
import { createSettingsEngine, type SettingDef, type SettingEntry } from '../settings';
import { keepLanguagesConsistent, setDefaultLanguage } from './consistency';
import { enabledLanguagesSetting, language } from './settings';

function setup(entries: SettingEntry[] = []) {
  const s = createSettingsEngine({ entries });
  s.register(language as SettingDef);
  s.register(enabledLanguagesSetting as SettingDef);
  return s;
}
const app = (id: string, value: SettingEntry['value']): SettingEntry => ({
  id,
  level: 'app',
  scope: {},
  value,
});

describe('languages model (SPEC §13 D16)', () => {
  it('moving the default keeps every other language enabled', async () => {
    const s = setup([app('core.language', 'en'), app('core.language.enabled', ['en', 'es', 'fr'])]);
    keepLanguagesConsistent(s);
    await setDefaultLanguage(s, 'fr');
    expect(s.get(language)).toBe('fr');
    expect(s.get(enabledLanguagesSetting)).toEqual(['en', 'es', 'fr']);
  });

  it('a default that is not enabled is added at the end', async () => {
    const s = setup([app('core.language', 'en'), app('core.language.enabled', ['en'])]);
    await setDefaultLanguage(s, 'es');
    expect(s.get(enabledLanguagesSetting)).toEqual(['en', 'es']);
  });

  it('ignores unknown codes', async () => {
    const s = setup();
    await setDefaultLanguage(s, 'xx');
    expect(s.get(language)).toBe('en');
  });

  it('the default is always in the list: a list without it gets it back, first', async () => {
    const s = setup([app('core.language', 'es')]);
    keepLanguagesConsistent(s);
    await s.set(enabledLanguagesSetting, 'app', ['fr']);
    expect(s.get(enabledLanguagesSetting)).toEqual(['es', 'fr']);
  });

  it('the list is never empty', async () => {
    const s = setup([app('core.language', 'fr'), app('core.language.enabled', ['fr', 'en'])]);
    keepLanguagesConsistent(s);
    await s.set(enabledLanguagesSetting, 'app', []);
    expect(s.get(enabledLanguagesSetting)).toEqual(['fr']);
  });

  it('cleans stored or loaded values at once (unknown codes, duplicates)', () => {
    const s = setup([
      app('core.language', 'es'),
      app('core.language.enabled', ['fr', 'xx', 'fr', 'en']),
    ]);
    keepLanguagesConsistent(s);
    expect(s.get(enabledLanguagesSetting)).toEqual(['es', 'fr', 'en']);
  });

  it('writes nothing when consistent', () => {
    const s = setup([app('core.language', 'es'), app('core.language.enabled', ['fr', 'es'])]);
    keepLanguagesConsistent(s);
    expect(s.source(enabledLanguagesSetting)).toBe('app');
    expect(s.get(enabledLanguagesSetting)).toEqual(['fr', 'es']);
  });

  it('stops after unsubscribe', async () => {
    const s = setup([app('core.language', 'es'), app('core.language.enabled', ['es'])]);
    const off = keepLanguagesConsistent(s);
    off();
    await s.set(enabledLanguagesSetting, 'app', ['fr']);
    expect(s.get(enabledLanguagesSetting)).toEqual(['fr']);
  });
});

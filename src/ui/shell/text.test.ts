import { describe, expect, it } from 'vitest';
import en from './i18n/en.json';
import es from './i18n/es.json';
import fr from './i18n/fr.json';
import { createTranslate } from './text';

describe('shell text', () => {
  it('has the same keys in EN, ES and FR', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });
  it('fills placeholders and falls back to EN then the key', () => {
    let lang = 'fr';
    const t = createTranslate(() => lang);
    expect(t('shell.launch.toolCount', { count: 3 })).toBe('3 outils');
    lang = 'xx';
    expect(t('shell.launch.allTools')).toBe('All tools');
    expect(t('nope')).toBe('nope');
  });
});

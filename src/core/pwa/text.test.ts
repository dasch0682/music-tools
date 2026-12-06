import { describe, expect, it } from 'vitest';
import en from './i18n/en.json';
import es from './i18n/es.json';
import fr from './i18n/fr.json';
import { pwaText } from './text';

describe('pwa i18n', () => {
  it('has the same keys in EN, ES and FR, all owned by core.pwa', () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(en)) expect(k.startsWith('core.pwa.')).toBe(true);
  });

  it('looks up by language and falls back to EN', () => {
    expect(pwaText('es', 'core.pwa.update.later')).toBe(es['core.pwa.update.later']);
    expect(pwaText('xx', 'core.pwa.update.later')).toBe(en['core.pwa.update.later']);
  });
});

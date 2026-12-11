import { describe, expect, it } from 'vitest';
import { allTables, createTranslate } from '../../core/i18n';

/** Hands-free texts never send the user to "the settings" without naming the drawer (T42). */
const VAGUE =
  /see settings|voir les réglages|ver (los )?ajustes|in the settings\.?$|dans les réglages\.?$|en los ajustes\.?$/i;

describe('release matrix (T42)', () => {
  it('has the real-phone hands-free row (Android phone, iPhone, Bluetooth pedal or keyboard)', () => {
    const files = import.meta.glob<string>('/docs/checklists/T25-release-matrix.md', {
      eager: true,
      query: '?raw',
      import: 'default',
    });
    const text = Object.values(files)[0] ?? '';
    const row = text.split('\n').find((l) => /^\| 26 \|/.test(l)) ?? '';
    expect(row).toMatch(/Hands-free/);
    expect(row).toMatch(/Android phone/);
    expect(row).toMatch(/iPhone/);
    expect(row).toMatch(/Bluetooth pedal or keyboard/);
    expect(text).not.toMatch(/\(desktop\), big tap zone \(phone\)/);
  });
});

describe('hands-free texts', () => {
  for (const lang of ['en', 'es', 'fr'] as const) {
    const t = createTranslate(() => lang, allTables);
    const drawer = t('settings.drawer.handsfree');
    const keys = ['handsfree.off', 'handsfree.tapZone.off', 'handsfree.availability'];

    it(`${lang}: the texts do not point vaguely; their action names the ${drawer} drawer (T44)`, () => {
      for (const key of keys) expect(t(key), key).not.toMatch(VAGUE);
      for (const key of ['settings.action.handsfree.name', 'settings.action.tapZone.name'])
        expect(t(key), key).toContain(drawer);
    });

    it(`${lang}: no handsfree.* text says "(see settings)" without the drawer`, () => {
      const all = Object.entries(allTables[lang] ?? {}).filter(([k]) => k.startsWith('handsfree.'));
      expect(all.length).toBeGreaterThan(10);
      for (const [key, text] of all) {
        if (/\(see settings\)|\(voir les réglages\)|\(ver ajustes\)/i.test(String(text)))
          expect(String(text), key).toContain(drawer);
      }
    });
  }
});

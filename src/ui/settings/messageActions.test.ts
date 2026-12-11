import { describe, expect, it } from 'vitest';
import { allTables, createTranslate } from '../../core/i18n';
import { ACTIONS } from './actions';
import { settingsHref } from './route';

/**
 * T44: the message keys that point at the settings, with the action each one carries. The
 * components that show them are tested next to the components (recorder, looper, drone, tuner,
 * cleanup, storage, handsfree, backup); this table is the one list of keys and targets.
 */
const KEYS: readonly [key: string, action: keyof typeof ACTIONS, href?: string][] = [
  ['recorder.blocked', 'dataLimit', '#/settings/storage/core.storage.maxDataMb'],
  ['cleanup.blocked.message', 'dataLimit', '#/settings/storage/core.storage.maxDataMb'],
  ['storage.space.full', 'dataLimit', '#/settings/storage/core.storage.maxDataMb'],
  ['recorder.notice.autoStopSpace', 'dataLimit', '#/settings/storage/core.storage.maxDataMb'],
  ['cleanup.bar.limit', 'dataLimit', '#/settings/storage/core.storage.maxDataMb'],
  ['recorder.notice.autoStopFile', 'fileLimit', '#/settings/storage/core.storage.maxFileMb'],
  ['recorder.notice.fileLimit', 'fileLimit', '#/settings/storage/core.storage.maxFileMb'],
  ['looper.notice.fileLimit', 'fileLimit', '#/settings/storage/core.storage.maxFileMb'],
  ['recorder.notice.deleted', 'cleanup'],
  ['looper.notice.deleted', 'cleanup'],
  ['recorder.take.confirmDelete', 'cleanup'],
  ['looper.track.confirmDelete', 'cleanup'],
  ['recorder.notice.spaceLimit', 'cleanup'],
  ['drone.reference.hint', 'music', '#/settings/music'],
  ['tuner.advanced.hint', 'transposition', '#/settings/tuner/core.music.transposition'],
  ['handsfree.off', 'handsfree', '#/settings/handsfree'],
  ['handsfree.availability', 'handsfree', '#/settings/handsfree'],
  ['handsfree.tapZone.off', 'tapZone', '#/settings/handsfree/core.handsfree.tapZone'],
  ['backup.warning', 'settingsFile', '#/settings/storage/settingsFile'],
  ['backup.save.hint', 'settingsFile', '#/settings/storage/settingsFile'],
];

/** Wordings that sent the user to "the settings" without a button (found before T44). */
const OLD_WORDING = [
  /in the app settings/i,
  /in the settings/i,
  /settings menu/i,
  /drawer of the settings/i,
  /dans les réglages/i,
  /menu des réglages/i,
  /des réglages\b/i,
  /en los ajustes/i,
  /menú de ajustes/i,
  /de los ajustes/i,
  /ajustes de la app/i,
];

describe('message actions (T44)', () => {
  it('lists the 20 keys, each with a target', () => {
    expect(KEYS).toHaveLength(20);
    expect(new Set(KEYS.map(([k]) => k)).size).toBe(20);
  });

  it.each(KEYS)('%s → %s', (_key, action, href) => {
    const to = ACTIONS[action].to;
    if (to === 'cleanup') expect(href).toBeUndefined();
    else expect(settingsHref(to.drawer, to.id)).toBe(href);
  });

  for (const lang of ['en', 'es', 'fr'] as const) {
    const t = createTranslate(() => lang, allTables);

    it(`${lang}: no key says "in the app settings" or the like (the button says it)`, () => {
      for (const [key] of KEYS) {
        const text = allTables[lang]?.[key] ?? '';
        expect(text, key).not.toBe('');
        for (const re of OLD_WORDING) expect(text, key).not.toMatch(re);
      }
    });

    it(`${lang}: every action has a visible label and an accessible name starting with it`, () => {
      for (const [name, action] of Object.entries(ACTIONS)) {
        const label = t(action.labelKey);
        expect(label, name).not.toBe(action.labelKey);
        expect(t(action.nameKey), name).toContain(label);
      }
    });

    it(`${lang}: microphone-refused errors have a help sentence and no settings action`, () => {
      for (const key of ['tuner.error.denied', 'recorder.error.denied']) {
        const text = allTables[lang]?.[key] ?? '';
        expect(text, key).toMatch(/\S+\s+\S+\s+\S+/);
        for (const re of OLD_WORDING) expect(text, key).not.toMatch(re);
      }
    });
  }

  it('language.firstLaunch.defaultHint keeps its text and has no action', () => {
    expect(allTables.en?.['language.firstLaunch.defaultHint']).toBe(
      'You can change it later in the settings.',
    );
    expect(KEYS.some(([k]) => k === 'language.firstLaunch.defaultHint')).toBe(false);
  });
});

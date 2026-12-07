import { describe, expect, it } from 'vitest';
import { MIGRATIONS, MigrationError, migrateEntries, type MigrationStep } from './migrations';
import type { SettingEntry } from '../settings';

const app = (id: string, value: SettingEntry['value']): SettingEntry => ({
  id,
  level: 'app',
  scope: {},
  value,
});

// A made-up history of the settings schema (the real one has only the 0 -> 1 step so far).
const STEPS: MigrationStep[] = [
  { from: 0, to: 1, summary: 'unversioned' },
  {
    from: 1,
    to: 2,
    summary: 'rename, remove, add, reinterpret',
    renamed: { 'tuner.ref': 'tuner.a4' },
    removed: ['old.gone'],
    added: ['tuner.brandNew'],
    reinterpreted: ['metronome.bpm'],
    convert: { 'metronome.bpm': (v) => (typeof v === 'number' ? Math.min(300, v) : undefined) },
  },
  {
    from: 2,
    to: 3,
    summary: 'rename again',
    renamed: { 'tuner.a4': 'tuner.reference' },
  },
];

describe('migrateEntries', () => {
  it('moves renamed settings at every level, piece overrides included', () => {
    const entries: SettingEntry[] = [
      app('tuner.ref', 432),
      { id: 'tuner.ref', level: 'preset', scope: { preset: 'p1' }, value: 415 },
      { id: 'tuner.ref', level: 'tool', scope: { preset: 'p1', tool: 'tuner' }, value: 420 },
      { id: 'tuner.ref', level: 'piece', scope: { piece: 'pc1' }, value: 442 },
    ];
    const out = migrateEntries(entries, 1, 2, STEPS);
    expect(out.map((e) => [e.id, e.level, e.value])).toEqual([
      ['tuner.a4', 'app', 432],
      ['tuner.a4', 'preset', 415],
      ['tuner.a4', 'tool', 420],
      ['tuner.a4', 'piece', 442],
    ]);
    expect(out[3]?.scope).toEqual({ piece: 'pc1' });
  });

  it('drops removed settings and leaves new settings out, so they read as their default', () => {
    const out = migrateEntries([app('old.gone', 1), app('keep.me', 'x')], 1, 2, STEPS);
    expect(out.map((e) => e.id)).toEqual(['keep.me']);
    expect(out.some((e) => e.id === 'tuner.brandNew')).toBe(false);
  });

  it('converts reinterpreted values and drops the ones that cannot be converted', () => {
    expect(migrateEntries([app('metronome.bpm', 999)], 1, 2, STEPS)[0]?.value).toBe(300);
    expect(migrateEntries([app('metronome.bpm', 'fast')], 1, 2, STEPS)).toEqual([]);
  });

  it('runs every step in order from the file version to the target', () => {
    const out = migrateEntries([app('tuner.ref', 430), app('old.gone', 1)], 0, 3, STEPS);
    expect(out.map((e) => [e.id, e.value])).toEqual([['tuner.reference', 430]]);
    // Starting later skips the earlier steps.
    expect(migrateEntries([app('tuner.a4', 431)], 2, 3, STEPS)[0]?.id).toBe('tuner.reference');
  });

  it('does nothing for the same version', () => {
    const entries = [app('tuner.ref', 1)];
    expect(migrateEntries(entries, 3, 3, STEPS)).toEqual(entries);
  });

  it('keeps a value already stored under the new id when both exist', () => {
    const out = migrateEntries([app('tuner.ref', 432), app('tuner.a4', 440)], 1, 2, STEPS);
    expect(out).toHaveLength(1);
    expect(out[0]?.value).toBe(440);
    // Whatever the order in the file.
    const rev = migrateEntries([app('tuner.a4', 440), app('tuner.ref', 432)], 1, 2, STEPS);
    expect(rev[0]?.value).toBe(440);
  });

  it('keeps extra fields (shared entries carry a tool) and does not change the input', () => {
    const shared = [{ id: 'tuner.ref', level: 'tool', tool: 'tuner', value: 1 }];
    const copy = structuredClone(shared);
    const out = migrateEntries(shared, 1, 2, STEPS);
    expect(out[0]).toEqual({ id: 'tuner.a4', level: 'tool', tool: 'tuner', value: 1 });
    expect(shared).toEqual(copy);
  });

  it('fails when a step is missing', () => {
    expect(() => migrateEntries([], 1, 3, [STEPS[1] as MigrationStep])).toThrow(MigrationError);
    expect(() => migrateEntries([], 5, 6, STEPS)).toThrow(/No migration from settings version 5/);
  });

  it('the real steps run from 0 and are contiguous', () => {
    expect(MIGRATIONS[0]).toMatchObject({ from: 0, to: 1 });
    MIGRATIONS.forEach((s, i) => expect([s.from, s.to]).toEqual([i, i + 1]));
  });
});

describe('step 5 -> 6: one list of enabled languages (SPEC §13 D16)', () => {
  const ids = (list: SettingEntry[]) =>
    Object.fromEntries(list.map((e) => [e.id, e.value] as const));

  it('old default + old additional languages -> new list, default first, then app order', () => {
    const out = migrateEntries(
      [
        app('core.language', 'es'),
        app('core.language.extra', ['fr', 'en']),
        app('core.theme', 'dark'),
      ],
      5,
      6,
    );
    expect(ids(out)).toEqual({
      'core.language': 'es',
      'core.language.enabled': ['es', 'en', 'fr'],
      'core.theme': 'dark',
    });
  });

  it('a stale list that already held the default does not duplicate it', () => {
    const out = migrateEntries(
      [app('core.language', 'fr'), app('core.language.extra', ['fr'])],
      5,
      6,
    );
    expect(ids(out)['core.language.enabled']).toEqual(['fr']);
  });

  it('only a default stored: the list is just that language', () => {
    const out = migrateEntries([app('core.language', 'fr')], 5, 6);
    expect(ids(out)).toEqual({ 'core.language': 'fr', 'core.language.enabled': ['fr'] });
  });

  it('only additional languages stored: the default is English (old default value)', () => {
    const out = migrateEntries([app('core.language.extra', ['fr'])], 5, 6);
    expect(ids(out)).toEqual({ 'core.language.enabled': ['en', 'fr'] });
  });

  it('nothing stored about languages: nothing written (defaults apply)', () => {
    expect(migrateEntries([app('core.theme', 'dark')], 5, 6)).toEqual([app('core.theme', 'dark')]);
  });

  it('works from version 0 too (older share links and files)', () => {
    const out = migrateEntries([app('core.language', 'es'), app('core.language.extra', ['en'])], 0);
    expect(ids(out)['core.language.enabled']).toEqual(['es', 'en']);
  });
});

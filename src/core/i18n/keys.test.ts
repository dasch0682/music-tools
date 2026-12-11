import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './languages';

/**
 * The missing-key check (runs in `npm test`, so in CI): every i18n folder has EN/ES/FR with
 * the same keys, and every key written literally in source exists in EN. A plural text (D26) is
 * `<key>.one` + `<key>.other` in all three; `<key>.many` is optional per language.
 */
const SRC = join(process.cwd(), 'src');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}
const files = walk(SRC);
const posix = (p: string) => relative(SRC, p).split(sep).join('/');

/** `src/core/<area>/i18n` -> `core.<area>.`; `src/{tools,ui}/<name>/i18n` -> `<name>.`. */
function prefixOf(dir: string): string {
  const [first, second] = dir.split('/');
  return first === 'core' ? `core.${second}.` : `${second}.`;
}

const dirs = [
  ...new Set(
    files
      .filter((f) => /\/i18n\/[a-z]+\.json$/.test(f))
      .map((f) => f.replace(/\/[a-z]+\.json$/, '')),
  ),
];
const read = (dir: string, code: string): Record<string, string> =>
  JSON.parse(readFileSync(join(dir, `${code}.json`), 'utf8')) as Record<string, string>;
/** Bases with both `.one` and `.other` in the table. */
function pluralKeys(table: Record<string, string>): Set<string> {
  return new Set(
    Object.keys(table)
      .filter((k) => k.endsWith('.other'))
      .map((k) => k.slice(0, -'.other'.length))
      .filter((base) => `${base}.one` in table),
  );
}
/** The keys every language must have: all but the `.many` forms of plural texts. */
function requiredKeys(table: Record<string, string>): string[] {
  const plural = pluralKeys(table);
  return Object.keys(table)
    .filter((k) => !(k.endsWith('.many') && plural.has(k.slice(0, -'.many'.length))))
    .sort();
}
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('i18n key files', () => {
  it('finds key files', () => {
    expect(dirs.length).toBeGreaterThan(2);
  });

  for (const dir of dirs) {
    const name = posix(dir);
    describe(name, () => {
      const en = read(dir, 'en');
      for (const { code } of LANGUAGES) {
        it(`${code}.json has the same keys and placeholders as EN, filled in`, () => {
          const table = read(dir, code);
          expect(requiredKeys(table)).toEqual(requiredKeys(en));
          for (const [key, text] of Object.entries(table)) {
            expect(text.trim(), `${code} ${key} is empty`).not.toBe('');
            expect(placeholders(text), `${code} ${key} placeholders`).toEqual(
              placeholders(en[key] ?? en[key.replace(/\.many$/, '.other')] ?? ''),
            );
          }
        });
      }
      it('keys start with the owning folder', () => {
        const prefix = prefixOf(name);
        for (const key of Object.keys(en)) expect(key.startsWith(prefix), key).toBe(true);
      });
    });
  }

  it('has no key defined in two folders', () => {
    const seen = new Map<string, string>();
    for (const dir of dirs) {
      for (const key of Object.keys(read(dir, 'en'))) {
        expect(seen.get(key), `${key} also in ${seen.get(key)}`).toBeUndefined();
        seen.set(key, posix(dir));
      }
    }
  });
});

describe('keys used in source', () => {
  const tables = LANGUAGES.map(
    ({ code }) => Object.assign({}, ...dirs.map((d) => read(d, code))) as Record<string, string>,
  );
  const known = new Set(dirs.flatMap((d) => Object.keys(read(d, 'en'))));
  const plural = new Set(
    [...pluralKeys(tables[0] ?? {})].filter((k) => tables.every((t) => pluralKeys(t).has(k))),
  );
  const sources = files.filter((f) => /\.(ts|svelte)$/.test(f) && !/\.test\.ts$/.test(f));
  // t('a.b'), t("a.b") and `xxxKey: 'a.b'` (labelKey, nameKey, ...). Template strings are dynamic.
  // The second group is set when the call passes a `count`: then a plural text is accepted.
  const callPattern = /\bt\(\s*['"]([\w.]+)['"](\s*,\s*\{[^}]*\bcount\b)?/g;
  const patterns = [callPattern, /\b\w*Key\s*[:=]\s*['"]([\w.]+)['"]/g];

  function missingIn(text: string): string[] {
    return patterns.flatMap((re) =>
      [...text.matchAll(re)]
        .filter((m) => !known.has(m[1] ?? '') && !(m[2] && plural.has(m[1] ?? '')))
        .map((m) => m[1] ?? ''),
    );
  }

  it('every literal key exists in EN', () => {
    const missing = sources.flatMap((file) =>
      missingIn(readFileSync(file, 'utf8')).map((key) => `${posix(file)}: ${key}`),
    );
    expect(missing).toEqual([]);
  });

  it('the checker itself finds a missing key', () => {
    expect(missingIn("t('shell.launch.title') t('nope.key')")).toEqual(['nope.key']);
  });

  it('accepts a plural key only when the call passes a count', () => {
    expect(missingIn("t('shell.launch.toolCount', { count: 2 })")).toEqual([]);
    expect(missingIn("t('shell.launch.toolCount', {\n  count,\n})")).toEqual([]);
    expect(missingIn("t('shell.launch.toolCount')")).toEqual(['shell.launch.toolCount']);
    expect(missingIn("t('nope.key', { count: 2 })")).toEqual(['nope.key']);
  });

  it('has the converted count texts as plural keys in EN, ES and FR (T37)', () => {
    const converted = [
      'cleanup.confirm.text',
      'cleanup.deleted',
      'cleanup.row.used',
      'history.notice.unknown',
      'history.notice.invalid',
      'history.notice.pieces',
      'history.manager.safetyHint',
      'shell.launch.toolCount',
      'backup.restore.audioCount',
      'sharing.import.values',
      'sharing.import.skipped',
      'sharing.import.unknownTools',
      'metronome.countIn.bars',
    ];
    for (const key of converted) {
      expect(plural.has(key), key).toBe(true);
      for (const table of tables) expect(table[key], key).toBeUndefined();
    }
  });

  it('has no plural mark glued to a word in any UI text (D26)', () => {
    // "Entrée (s)" (seconds) has a space before the mark and is not matched.
    const mark = /\p{L}\((s|es)\)/u;
    expect('file(s) sélectionné(s)').toMatch(mark);
    expect('Entrée (s)').not.toMatch(mark);
    const bad = tables.flatMap((t) => Object.entries(t).filter(([, text]) => mark.test(text)));
    expect(bad).toEqual([]);
  });
});

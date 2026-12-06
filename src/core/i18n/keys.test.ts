import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGUAGES } from './languages';

/**
 * The missing-key check (runs in `npm test`, so in CI): every i18n folder has EN/ES/FR with
 * the same keys, and every key written literally in source exists in EN.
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
          expect(Object.keys(table).sort()).toEqual(Object.keys(en).sort());
          for (const [key, text] of Object.entries(table)) {
            expect(text.trim(), `${code} ${key} is empty`).not.toBe('');
            expect(placeholders(text), `${code} ${key} placeholders`).toEqual(
              placeholders(en[key] ?? ''),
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
  const known = new Set(dirs.flatMap((d) => Object.keys(read(d, 'en'))));
  const sources = files.filter((f) => /\.(ts|svelte)$/.test(f) && !/\.test\.ts$/.test(f));
  // t('a.b'), t("a.b") and `xxxKey: 'a.b'` (labelKey, nameKey, ...). Template strings are dynamic.
  const callPattern = /\bt\(\s*['"]([\w.]+)['"]/g;
  const patterns = [callPattern, /\b\w*Key\s*[:=]\s*['"]([\w.]+)['"]/g];

  it('every literal key exists in EN', () => {
    const missing: string[] = [];
    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      for (const re of patterns) {
        for (const m of text.matchAll(re)) {
          if (!known.has(m[1] ?? '')) missing.push(`${posix(file)}: ${m[1]}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('the checker itself finds a missing key', () => {
    const sample = "t('shell.launch.title') t('nope.key')";
    const found = [...sample.matchAll(callPattern)]
      .map((m) => m[1])
      .filter((k) => !known.has(k ?? ''));
    expect(found).toEqual(['nope.key']);
  });
});

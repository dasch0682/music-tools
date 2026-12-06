import { LANGUAGES } from './languages';
import type { Table, Tables } from './translate';

/**
 * Every `i18n/{en,es,fr}.json` under `src/` (one key file per tool or core area, AGENTS.md
 * "i18n keys"), merged into one table per language. Keys are unique across files because each
 * starts with its owning folder; the test in `keys.test.ts` checks that.
 */
const files = import.meta.glob<Table>('/src/**/i18n/*.json', { eager: true, import: 'default' });

function merge(): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const { code } of LANGUAGES) out[code] = {};
  for (const [path, table] of Object.entries(files)) {
    const code = /\/([a-z]+)\.json$/.exec(path)?.[1];
    const target = code === undefined ? undefined : out[code];
    if (target) Object.assign(target, table);
  }
  return out;
}

export const allTables: Tables = merge();

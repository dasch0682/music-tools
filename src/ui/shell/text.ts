import en from './i18n/en.json';
import es from './i18n/es.json';
import fr from './i18n/fr.json';

/**
 * Minimal lookup for the shell's own strings. T04 (#4) brings the real i18n core; the
 * shell then switches to it and keeps these key files.
 */
export type Translate = (key: string, params?: Record<string, string | number>) => string;

const tables: Record<string, Record<string, string>> = { en, es, fr };

export function createTranslate(lang: () => string): Translate {
  return (key, params) => {
    const text = tables[lang()]?.[key] ?? tables.en?.[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (m, name: string) => String(params?.[name] ?? m));
  };
}

import en from './i18n/en.json';
import es from './i18n/es.json';
import fr from './i18n/fr.json';

/** Minimal lookup for the update prompt's strings until T04 (#4) brings the real i18n core. */
const tables: Record<string, Record<string, string>> = { en, es, fr };

export function pwaText(lang: string, key: keyof typeof en): string {
  return tables[lang]?.[key] ?? en[key];
}

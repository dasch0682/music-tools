/** Key -> text for one language. */
export type Table = Readonly<Record<string, string>>;
/** Language code -> table. */
export type Tables = Readonly<Record<string, Table>>;
export type Params = Readonly<Record<string, string | number>>;
export type Translate = (key: string, params?: Params) => string;

/** Fallback language: EN is the source (AGENTS.md "i18n keys"). */
export const FALLBACK_LANGUAGE = 'en';

/** Look up `key` in `lang`, then EN, then the key itself; fill `{name}` placeholders. */
export function translate(tables: Tables, lang: string, key: string, params?: Params): string {
  const text = tables[lang]?.[key] ?? tables[FALLBACK_LANGUAGE]?.[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => String(params?.[name] ?? m));
}

/** A `Translate` bound to the current language (read on every call, so it follows changes). */
export function createTranslate(lang: () => string, tables: Tables): Translate {
  return (key, params) => translate(tables, lang(), key, params);
}

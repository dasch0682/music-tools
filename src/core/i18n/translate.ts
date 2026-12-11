/** Key -> text for one language. */
export type Table = Readonly<Record<string, string>>;
/** Language code -> table. */
export type Tables = Readonly<Record<string, Table>>;
export type Params = Readonly<Record<string, string | number>>;
export type Translate = (key: string, params?: Params) => string;

/** Fallback language: EN is the source (AGENTS.md "i18n keys"). */
export const FALLBACK_LANGUAGE = 'en';

/**
 * The text of `key` in one language. With a `count`, a plural text (D26) is picked first:
 * `<key>.<category of Intl.PluralRules>`, else `<key>.other`; else the plain `<key>`.
 */
function lookup(tables: Tables, lang: string, key: string, count?: number): string | undefined {
  const table = tables[lang];
  if (!table) return undefined;
  if (count !== undefined) {
    const category = new Intl.PluralRules(lang).select(count);
    const form = table[`${key}.${category}`] ?? table[`${key}.other`];
    if (form !== undefined) return form;
  }
  return table[key];
}

/**
 * Look up `key` in `lang`, then EN, then the key itself; fill `{name}` placeholders.
 * `params.count` selects the plural form, with the rules of the language the text comes from.
 */
export function translate(tables: Tables, lang: string, key: string, params?: Params): string {
  const count = params?.['count'] === undefined ? undefined : Number(params['count']);
  const text =
    lookup(tables, lang, key, count) ?? lookup(tables, FALLBACK_LANGUAGE, key, count) ?? key;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => String(params?.[name] ?? m));
}

/** A `Translate` bound to the current language (read on every call, so it follows changes). */
export function createTranslate(lang: () => string, tables: Tables): Translate {
  return (key, params) => translate(tables, lang(), key, params);
}

/** Languages the app offers (SPEC §4). Names are shown in their own language, not translated. */
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]['code'];

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export function isLanguage(code: unknown): code is LanguageCode {
  return LANGUAGES.some((l) => l.code === code);
}

/**
 * The enabled languages in their stored order (SPEC §13 D16). Unknown codes and duplicates are
 * dropped; the default (falls back to `DEFAULT_LANGUAGE` if unknown) is always included: put
 * first when it is missing. Never empty.
 */
export function enabledLanguages(
  defaultLanguage: string,
  enabled: readonly unknown[],
): LanguageCode[] {
  const first = isLanguage(defaultLanguage) ? defaultLanguage : DEFAULT_LANGUAGE;
  const list = enabled.filter(
    (c, i): c is LanguageCode => isLanguage(c) && enabled.indexOf(c) === i,
  );
  return list.includes(first) ? list : [first, ...list];
}

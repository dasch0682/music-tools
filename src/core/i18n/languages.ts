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
 * The enabled languages: the default first, then the others in the app's order.
 * Unknown codes and duplicates are dropped; the default is always included.
 */
export function enabledLanguages(
  defaultLanguage: string,
  extra: readonly unknown[],
): LanguageCode[] {
  const first = isLanguage(defaultLanguage) ? defaultLanguage : DEFAULT_LANGUAGE;
  return [first, ...LANGUAGES.map((l) => l.code).filter((c) => c !== first && extra.includes(c))];
}

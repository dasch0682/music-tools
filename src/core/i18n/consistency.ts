import type { SettingsApi, Unsubscribe } from '../settings';
import { enabledLanguages, isLanguage } from './languages';
import { enabledLanguagesSetting, language } from './settings';

const same = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Keep the language settings consistent (SPEC §13 D16): the enabled list is never empty, holds
 * only known languages once each, and always includes the default language. Runs at once
 * (cleans stored or loaded values) and on every change of either setting; only writes when a
 * fix is needed. Both settings must be registered. Returns the function that stops it.
 */
export function keepLanguagesConsistent(settings: SettingsApi): Unsubscribe {
  const check = () => {
    const current = settings.get(language);
    const enabled = settings.get(enabledLanguagesSetting);
    const fixed = enabledLanguages(current, enabled);
    if (!same(fixed, enabled)) {
      void settings.set(enabledLanguagesSetting, 'app', fixed).catch(() => undefined);
    }
    if (!isLanguage(current)) {
      void settings.set(language, 'app', fixed[0] ?? 'en').catch(() => undefined);
    }
  };
  const offLanguage = settings.subscribe(language, {}, check);
  const offEnabled = settings.subscribe(enabledLanguagesSetting, {}, check);
  return () => {
    offLanguage();
    offEnabled();
  };
}

/** Make `code` the default language; it is added at the end of the enabled languages if missing. */
export async function setDefaultLanguage(settings: SettingsApi, code: string): Promise<void> {
  if (!isLanguage(code)) return;
  const enabled = settings.get(enabledLanguagesSetting);
  const writes = [settings.set(language, 'app', code)];
  if (!enabled.includes(code)) {
    writes.push(
      settings.set(enabledLanguagesSetting, 'app', enabledLanguages(code, [...enabled, code])),
    );
  }
  await Promise.all(writes);
}

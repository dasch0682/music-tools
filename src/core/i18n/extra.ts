import type { SettingsApi, Unsubscribe } from '../settings';
import { extraLanguages, language } from './settings';

/**
 * The default language is never also an additional language (SPEC §13 D15): whenever the
 * default language (`core.language`) is one of the additional languages
 * (`core.language.extra`), it is removed from that list. Runs at once (cleans a stale list)
 * and on every change, whoever changes it (settings menu, quick switch, loaded settings).
 * Both settings must be registered. Returns the function that stops it.
 */
export function keepDefaultOutOfExtra(settings: SettingsApi): Unsubscribe {
  const clean = () => {
    const current = settings.get(language);
    const extra = settings.get(extraLanguages);
    if (!extra.includes(current)) return;
    void settings
      .set(
        extraLanguages,
        'app',
        extra.filter((code) => code !== current),
      )
      .catch(() => undefined);
  };
  const offLanguage = settings.subscribe(language, {}, clean);
  const offExtra = settings.subscribe(extraLanguages, {}, clean);
  return () => {
    offLanguage();
    offExtra();
  };
}

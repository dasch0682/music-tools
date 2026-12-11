/** One-line summaries of the home rows: current values in the current view's scope (D23). */
import type { Translate } from '../../core/i18n';
import { APP_VERSION } from '../../core/schema/version';
import type { SettingScope, SettingsApi } from '../../core/settings';
import type { DataSpace } from '../../core/storage';
import { SETTINGS_MAP, TOOL_DRAWERS, isFeatureSetting, type DrawerId } from './drawers';
import type { Pickers } from './pickers';

export interface SummaryInput {
  settings: SettingsApi;
  t: Translate;
  /** Current preset; omitted in "All tools" or on the launch screen. */
  preset?: string | undefined;
  pickers?: Pickers;
  /** Data space (T26), once read from the storage. */
  space?: DataSpace | undefined;
}

const mb = (bytes: number) => (bytes / 1_048_576).toFixed(1);

export function drawerSummary(drawer: DrawerId, input: SummaryInput): string {
  const { settings, t, preset, pickers = {}, space } = input;
  const scope: SettingScope = {
    ...(preset === undefined ? {} : { preset }),
    ...(TOOL_DRAWERS.includes(drawer) ? { tool: drawer } : {}),
  };
  /** `text` of the current value, or nothing when the setting is not registered. */
  const part = (id: string, text: (value: unknown) => string): string[] =>
    settings.getDef(id) ? [text(settings.get(id, scope))] : [];
  const option = (id: string) =>
    part(id, (value) => {
      const found = settings.getDef(id)?.options?.find((o) => o.value === value);
      return found ? t(found.labelKey) : String(value);
    });
  const filled = (id: string, key: string) => part(id, (value) => t(key, { value: String(value) }));
  const onOff = (id: string, name: string) =>
    part(id, (value) => t(`settings.summary.${name}.${value === true ? 'on' : 'off'}`));
  const picked = (id: string, value: unknown) =>
    pickers[id]?.options.find((o) => o.value === value)?.label;

  const features = () => {
    const defs = SETTINGS_MAP[drawer].filter((id) => isFeatureSetting(id) && settings.getDef(id));
    if (defs.length === 0) return [];
    const shown = defs.filter((id) => settings.get(id, scope) === true).length;
    return [t('settings.summary.elements', { shown, total: defs.length })];
  };

  const parts = (): string[] => {
    switch (drawer) {
      case 'tuner':
        return [
          ...option('tuner.tuning'),
          ...filled('tuner.sensitivity', 'settings.summary.sensitivity'),
        ];
      case 'metronome':
        return [
          ...filled('metronome.tempo', 'settings.summary.bpm'),
          ...part('metronome.beats', (beats) =>
            settings.getDef('metronome.unit')
              ? `${String(beats)}/${String(settings.get('metronome.unit', scope))}`
              : String(beats),
          ),
          ...option('metronome.sound'),
        ];
      case 'drone':
        return [...option('drone.sound'), ...filled('drone.volume', 'settings.summary.volume')];
      case 'recorder':
      case 'looper':
        return features();
      case 'music':
        return [
          ...filled('core.music.a4', 'settings.summary.a4'),
          ...option('core.music.transposition'),
          ...option('core.music.noteNaming'),
        ];
      case 'handsfree':
        return [
          ...onOff('core.handsfree.keyboard', 'keyboard'),
          ...onOff('core.handsfree.pedal', 'pedal'),
          ...onOff('core.handsfree.tapZone', 'tapZone'),
        ];
      case 'display':
        return [
          ...option('core.theme'),
          ...option('core.textSize'),
          ...filled('core.wakeLock.timeoutMinutes', 'settings.summary.sleep'),
        ];
      case 'language':
        return [
          ...part('core.language.enabled', (list) =>
            (Array.isArray(list) ? list : [])
              .map((code) => picked('core.language.enabled', code) ?? String(code))
              .join(', '),
          ),
          ...part('core.defaultPreset', (id) => {
            const name = id ? picked('core.defaultPreset', id) : undefined;
            return name === undefined
              ? t('settings.summary.noPreset')
              : t('settings.summary.preset', { name });
          }),
        ];
      case 'storage':
        return space
          ? [
              t('settings.summary.storage', {
                used: mb(space.totalBytes),
                limit: mb(space.limits.maxDataBytes),
              }),
            ]
          : filled('core.storage.maxDataMb', 'settings.summary.storageLimit');
      case 'help':
        return [t('settings.summary.version', { version: APP_VERSION })];
    }
  };
  return parts().join(' · ');
}

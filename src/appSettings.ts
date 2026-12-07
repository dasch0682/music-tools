import { handsFreeSettings } from './core/handsfree';
import { extraLanguages, language, languageSetupDone } from './core/i18n';
import { toolMode } from './core/presets';
import type { SettingsApi } from './core/settings';
import { maxDataMbSetting, maxFileMb } from './core/storage';
import { textSize, theme } from './core/theme';
import { registerToolFeatures, type ToolRegistry } from './core/tools';
import { wakeLockTimeoutMinutes } from './core/wakelock';
import { defaultPreset } from './ui/shell';

/**
 * Every setting of the app, registered in one place (SPEC §5). The app and the settings schema
 * CI check (T27, `src/core/schema`) both use it, so a setting added here without a settings
 * schema version bump and migration step fails the tests (SPEC §13 D8).
 * `quotaBytes` only sets the device-dependent default of the data space (D12).
 */
export function registerAppSettings(
  settings: SettingsApi,
  registry: ToolRegistry,
  quotaBytes?: number,
): void {
  settings.register(defaultPreset);
  settings.register(toolMode);
  settings.register(language);
  settings.register(extraLanguages);
  settings.register(languageSetupDone);
  settings.register(theme);
  settings.register(textSize);
  settings.register(wakeLockTimeoutMinutes);
  for (const def of handsFreeSettings) settings.register(def);
  // Data space and per-file limits (T26, SPEC §13 D12, D14).
  settings.register(maxDataMbSetting(quotaBytes));
  settings.register(maxFileMb);
  // Feature visibility settings of every registered tool (T11).
  for (const tool of registry.list()) registerToolFeatures(settings, tool);
}

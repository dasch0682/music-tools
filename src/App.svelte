<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { createAudioCore, resumeOnGesture } from './core/audio';
  import {
    allTables,
    createTranslate,
    LANGUAGES,
    enabledLanguages,
    enabledLanguagesSetting,
    isLanguage,
    keepLanguagesConsistent,
    language as languageSetting,
    languageSetupDone,
  } from './core/i18n';
  import type { Preset, PresetsApi } from './core/presets';
  import type { SettingsHistoryApi } from './core/history';
  import type { SettingScope, SettingsApi } from './core/settings';
  import { connectDataLimits, type StorageApi } from './core/storage';
  import { registerServiceWorker, type UpdateControls } from './core/pwa';
  import {
    createBrowserWakeLockPort,
    createWakeLockController,
    wakeLockTimeoutMinutes,
  } from './core/wakelock';
  import {
    applyAppearance,
    textSize,
    theme,
    type TextSizeChoice,
    type ThemeChoice,
  } from './core/theme';
  import { FirstLaunch } from './ui/language';
  import { Shell, defaultPreset } from './ui/shell';
  import { createAppToolRegistry } from './appTools';
  import { registerAppSettings } from './appSettings';
  import UpdatePrompt from './ui/UpdatePrompt.svelte';
  import './app.css';

  interface Props {
    /** Settings cascade, loaded from storage before the app mounts (`main.ts`). */
    settings: SettingsApi;
    /** Presets, loaded from storage before the app mounts (`main.ts`). */
    presets: PresetsApi;
    /** Storage for backup and restore; omitted when it could not be opened (`main.ts`). */
    storage?: StorageApi | undefined;
    /** Quota the browser reported at start (bytes), for the data space default (SPEC §13 D12). */
    storageQuota?: number | undefined;
    /** Settings file and history (T27); omitted when storage could not be opened. */
    history?: SettingsHistoryApi | undefined;
  }
  const props: Props = $props();
  // One settings engine for the app's lifetime.
  const settings = untrack(() => props.settings);
  const presetsApi = untrack(() => props.presets);
  const storage = untrack(() => props.storage);

  // Tool tickets register their tools in `appTools.ts`; every setting is registered in
  // `appSettings.ts` (checked by the settings schema test, T27).
  const registry = createAppToolRegistry();
  registerAppSettings(
    settings,
    registry,
    untrack(() => props.storageQuota),
  );
  // Data space and per-file limits (T26); they drive the storage limits for the app's lifetime.
  connectDataLimits(
    settings,
    storage,
    untrack(() => props.storageQuota),
  );
  const audio = createAudioCore();
  const wakeLock = createWakeLockController(
    createBrowserWakeLockPort(),
    settings.get(wakeLockTimeoutMinutes),
  );

  // Language state mirrors the settings (SPEC §4), persisted through the cascade (T06).
  let language = $state(settings.get(languageSetting));
  // One ordered list of enabled languages; the default is the cursor in it (SPEC §13 D16).
  let enabled = $state(settings.get(enabledLanguagesSetting));
  let setupDone = $state(settings.get(languageSetupDone));
  const languages = $derived(enabledLanguages(language, enabled));
  const t = createTranslate(() => language, allTables);

  /**
   * First-launch pick and top-bar quick switch: move the default (the cursor) to `code`; the
   * other enabled languages stay enabled (SPEC §13 D16).
   */
  function pickLanguage(code: string) {
    if (!isLanguage(code)) return;
    language = code;
    void settings.set(languageSetting, 'app', code);
  }
  /** End of the first-launch flow: the default plus the picked languages, in app order. */
  function finishSetup(picked: string[]) {
    const list = LANGUAGES.map((l) => l.code).filter((c) => c === language || picked.includes(c));
    enabled = list;
    setupDone = true;
    void settings.set(enabledLanguagesSetting, 'app', list);
    void settings.set(languageSetupDone, 'app', true);
  }

  // Theme and text size follow the cascade for the view on screen (SPEC §5): a preset's values
  // apply while that preset is shown; All tools and the launch screen use the app values.
  let viewScope: SettingScope = $state({});
  let themeValue: ThemeChoice = $state(settings.get(theme));
  let textSizeValue: TextSizeChoice = $state(settings.get(textSize));
  $effect(() => {
    const scope = viewScope;
    const offTheme = settings.subscribe(theme, scope, (v) => (themeValue = v));
    const offSize = settings.subscribe(textSize, scope, (v) => (textSizeValue = v));
    return () => {
      offTheme();
      offSize();
    };
  });
  $effect(() => {
    applyAppearance(document.documentElement, themeValue, textSizeValue);
  });
  // Screen readers and spell checkers read the page language from <html lang> (T25, WCAG 3.1.1).
  $effect(() => {
    document.documentElement.lang = language;
  });

  let presetList: Preset[] = $state([]);
  const presetSummaries = $derived(
    presetList.map((p) => ({ id: p.id, name: p.name, toolIds: p.toolIds })),
  );

  // A new version waits until the user accepts; nothing is reloaded under them.
  let update: UpdateControls | undefined = $state();

  onMount(() => {
    // Going back in the settings history, loading a settings file or the settings menu
    // (SPEC §13 D6, D16) changes values under us.
    const stopLanguage = settings.subscribe(languageSetting, {}, (v) => {
      if (isLanguage(v)) language = v;
    });
    const stopEnabled = settings.subscribe(enabledLanguagesSetting, {}, (v) => (enabled = v));
    // The enabled list is never empty and always includes the default (SPEC §13 D16).
    const stopConsistency = keepLanguagesConsistent(settings);
    const stopSetup = settings.subscribe(languageSetupDone, {}, (v) => (setupDone = v));
    const stopPresets = presetsApi.subscribe((list) => (presetList = list));
    // Tests and dev server run without a service worker.
    if (import.meta.env.PROD) registerServiceWorker({ onUpdateReady: (c) => (update = c) });
    // The inactivity timeout is an app setting (SPEC §13 D4); a change applies at once.
    const stopTimeout = settings.subscribe(wakeLockTimeoutMinutes, {}, (m) =>
      wakeLock.setTimeoutMinutes(m),
    );
    const onInput = () => wakeLock.userInput();
    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart'] as const;
    for (const e of events) window.addEventListener(e, onInput, { passive: true });
    const stopResume = resumeOnGesture(audio);
    return () => {
      stopLanguage();
      stopEnabled();
      stopSetup();
      stopConsistency();
      stopPresets();
      stopTimeout();
      stopResume();
      audio.stopAll();
      for (const e of events) window.removeEventListener(e, onInput);
      wakeLock.dispose();
    };
  });
</script>

{#if !setupDone}
  <FirstLaunch {t} {language} onPickLanguage={pickLanguage} onFinish={finishSetup} />
{:else}
  <Shell
    tools={registry.list()}
    presets={presetSummaries}
    {presetsApi}
    defaultPresetId={settings.get(defaultPreset) || undefined}
    {languages}
    {language}
    {t}
    onLanguage={pickLanguage}
    onToolShown={(shown) => wakeLock.setToolShown(shown)}
    onScope={(scope) => (viewScope = scope)}
    onToolLeft={(id) => audio.stop(id)}
    {settings}
    {storage}
    settingsHistory={props.history}
    {audio}
  />
{/if}

{#if update}
  <UpdatePrompt
    message={t('core.pwa.update.message')}
    updateLabel={t('core.pwa.update.reload')}
    laterLabel={t('core.pwa.update.later')}
    onUpdate={() => update?.applyUpdate()}
    onLater={() => (update = undefined)}
  />
{/if}

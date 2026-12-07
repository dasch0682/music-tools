<script lang="ts">
  import { APP_NAME } from '../../core/app';
  import type { PresetSummary } from './types';
  import type { Translate } from '../../core/i18n';

  interface Props {
    presets: readonly PresetSummary[];
    /** `launch`, `all`, or `preset:<id>`. */
    value: string;
    languages: readonly string[];
    language: string;
    t: Translate;
    onSwitch: (value: string) => void;
    onLanguage: (lang: string) => void;
    /** Opens the detailed settings menu; no button when omitted. */
    onSettings?: (() => void) | undefined;
    /** Opens the preset manager; no button when omitted. */
    onPresets?: (() => void) | undefined;
    /** Opens backup and restore; no button when omitted. */
    onBackup?: (() => void) | undefined;
    /** Opens the settings file and history (T27); no button when omitted. */
    onSettingsFile?: (() => void) | undefined;
    /** Opens the hands-free help of the shown tool (T14); no button when omitted. */
    onHandsFree?: (() => void) | undefined;
    /** Opens the feedback form (T30); no button when omitted. */
    onFeedback?: (() => void) | undefined;
  }
  let {
    presets,
    value,
    languages,
    language,
    t,
    onSwitch,
    onLanguage,
    onSettings,
    onPresets,
    onBackup,
    onSettingsFile,
    onHandsFree,
    onFeedback,
  }: Props = $props();
</script>

<header class="topbar">
  <h1 class="name">{APP_NAME}</h1>
  <label class="switcher">
    <span class="sr">{t('shell.topbar.presetSwitcher')}</span>
    <select data-testid="preset-switcher" {value} onchange={(e) => onSwitch(e.currentTarget.value)}>
      <option value="launch">{t('shell.topbar.launch')}</option>
      <option value="all">{t('shell.launch.allTools')}</option>
      {#each presets as preset (preset.id)}
        <option value={`preset:${preset.id}`}>{preset.name}</option>
      {/each}
    </select>
  </label>
  {#if onPresets}
    <button type="button" class="manage" data-testid="open-presets" onclick={onPresets}
      >{t('presets.open')}</button
    >
  {/if}
  {#if onBackup}
    <button type="button" class="manage" data-testid="open-backup" onclick={onBackup}
      >{t('backup.open')}</button
    >
  {/if}
  {#if onSettingsFile}
    <button type="button" class="manage" data-testid="open-settings-file" onclick={onSettingsFile}
      >{t('history.open')}</button
    >
  {/if}
  {#if onHandsFree}
    <button type="button" class="manage" data-testid="open-handsfree" onclick={onHandsFree}
      >{t('handsfree.open')}</button
    >
  {/if}
  {#if onFeedback}
    <button type="button" class="manage" data-testid="open-feedback" onclick={onFeedback}
      >{t('core.feedback.open')}</button
    >
  {/if}
  {#if languages.length > 1}
    <div class="langs" role="group" aria-label={t('shell.topbar.language')}>
      {#each languages as lang (lang)}
        <button
          type="button"
          data-testid={`lang-${lang}`}
          aria-pressed={lang === language}
          {lang}
          onclick={() => onLanguage(lang)}>{lang.toUpperCase()}</button
        >
      {/each}
    </div>
  {/if}
  {#if onSettings}
    <button
      type="button"
      class="gear"
      data-testid="open-settings"
      aria-label={t('settings.open')}
      title={t('settings.open')}
      onclick={onSettings}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"
        />
      </svg>
    </button>
  {/if}
</header>

<style>
  .topbar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    padding-top: calc(0.5rem + env(safe-area-inset-top));
    flex-wrap: wrap;
    border-bottom: 1px solid var(--shell-border);
    background: var(--shell-surface);
  }
  .name {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
    margin-right: auto;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  select,
  .gear,
  .manage,
  .langs button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
  }
  select {
    max-width: 10rem;
  }
  .langs {
    display: flex;
    gap: 0.25rem;
  }
  .langs button,
  .manage,
  .gear {
    cursor: pointer;
  }
  .gear {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 2.5rem;
  }
  .langs button[aria-pressed='true'] {
    border-color: var(--shell-accent);
    color: var(--shell-accent);
    font-weight: 600;
  }
  select:focus-visible,
  .gear:focus-visible,
  .manage:focus-visible,
  .langs button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  @media (max-width: 480px) {
    .name {
      display: none;
    }
    select {
      margin-right: auto;
    }
  }
</style>

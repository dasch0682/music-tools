<script lang="ts">
  import { APP_NAME } from '../../core/app';
  import { AppMenu } from '../menu';
  import type { PresetSummary } from './types';
  import type { Translate } from '../../core/i18n';

  interface Props {
    presets: readonly PresetSummary[];
    /** `launch`, `all`, or `preset:<id>`. */
    value: string;
    languages: readonly string[];
    language: string;
    t: Translate;
    /** Name of the tool on screen; the app name when there is none. */
    title?: string | undefined;
    onSwitch: (value: string) => void;
    onLanguage: (lang: string) => void;
    /** Opens the detailed settings menu; no menu item when omitted. */
    onSettings?: (() => void) | undefined;
    /** Opens the preset manager; no menu item when omitted. */
    onPresets?: (() => void) | undefined;
    /** Opens backup and restore; no menu item when omitted. */
    onBackup?: (() => void) | undefined;
    /** Opens the settings file and history (T27); no menu item when omitted. */
    onSettingsFile?: (() => void) | undefined;
    /** Opens the hands-free help of the shown tool (T14); no menu item when omitted. */
    onHandsFree?: (() => void) | undefined;
    /** Opens the feedback form (T30); no menu item when omitted. */
    onFeedback?: (() => void) | undefined;
  }
  let {
    presets,
    value,
    languages,
    language,
    t,
    title,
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
  <h1 class="name" data-testid="topbar-title">{title ?? APP_NAME}</h1>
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
  <AppMenu
    {presets}
    {value}
    {t}
    {onSwitch}
    {onPresets}
    {onBackup}
    {onSettingsFile}
    {onHandsFree}
    {onFeedback}
    {onSettings}
  />
</header>

<style>
  .topbar {
    position: relative;
    z-index: 6;
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    /* 44px controls + 2 * 5px + 1px border = 55px (SPEC §13 D20: at most 56px). */
    padding: 5px 0.5rem 5px 1rem;
    padding-top: calc(5px + env(safe-area-inset-top));
    border-bottom: 1px solid var(--shell-border);
    background: var(--shell-surface);
  }
  .name {
    flex: 1 1 auto;
    min-width: 0;
    margin: 0;
    /* Capped so the tool name keeps its room beside three languages at the largest text size. */
    font-size: min(1rem, 17px);
    line-height: 1.25;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .langs {
    /* Above the menu's backdrop. */
    position: relative;
    z-index: 1;
    display: flex;
    gap: 0.25rem;
  }
  .langs button {
    width: 44px;
    height: 44px;
    padding: 0;
    font: inherit;
    font-size: 0.875rem;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    cursor: pointer;
  }
  .langs button[aria-pressed='true'] {
    border-color: var(--shell-accent);
    color: var(--shell-accent);
    font-weight: 600;
  }
  .langs button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
</style>

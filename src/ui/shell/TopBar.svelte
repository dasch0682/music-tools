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
  }
  let { presets, value, languages, language, t, onSwitch, onLanguage }: Props = $props();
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
</header>

<style>
  .topbar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    padding-top: calc(0.5rem + env(safe-area-inset-top));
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
  .langs button {
    cursor: pointer;
  }
  .langs button[aria-pressed='true'] {
    border-color: var(--shell-accent);
    color: var(--shell-accent);
    font-weight: 600;
  }
  select:focus-visible,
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

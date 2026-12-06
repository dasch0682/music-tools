<script lang="ts">
  import { LANGUAGES, type Translate } from '../../core/i18n';

  interface Props {
    t: Translate;
    /** Current default-language choice; the screen is shown in it. */
    language: string;
    /** Called as soon as a language is tapped, so the screen switches at once. */
    onPickLanguage: (code: string) => void;
    /** Called when the flow ends, with the additional languages picked (may be empty). */
    onFinish: (extra: string[]) => void;
  }
  let { t, language, onPickLanguage, onFinish }: Props = $props();

  let step: 'default' | 'extra' = $state('default');
  let extra: string[] = $state([]);

  function toggle(code: string, on: boolean) {
    extra = on ? [...extra.filter((c) => c !== code), code] : extra.filter((c) => c !== code);
  }
</script>

<main class="first" data-testid="first-launch">
  {#if step === 'default'}
    <h1>{t('language.firstLaunch.defaultTitle')}</h1>
    <p class="hint">{t('language.firstLaunch.defaultHint')}</p>
    <div class="choices" role="group" aria-label={t('language.firstLaunch.defaultTitle')}>
      {#each LANGUAGES as lang (lang.code)}
        <button
          type="button"
          class="choice"
          data-testid={`first-lang-${lang.code}`}
          aria-pressed={lang.code === language}
          lang={lang.code}
          onclick={() => onPickLanguage(lang.code)}>{lang.name}</button
        >
      {/each}
    </div>
    <button type="button" class="primary" data-testid="first-next" onclick={() => (step = 'extra')}>
      {t('language.firstLaunch.next')}
    </button>
  {:else}
    <h1>{t('language.firstLaunch.extraTitle')}</h1>
    <p class="hint">{t('language.firstLaunch.extraHint')}</p>
    <ul class="choices">
      {#each LANGUAGES as lang (lang.code)}
        <li>
          <label class="choice">
            <input
              type="checkbox"
              data-testid={`extra-lang-${lang.code}`}
              checked={lang.code === language || extra.includes(lang.code)}
              disabled={lang.code === language}
              onchange={(e) => toggle(lang.code, e.currentTarget.checked)}
            />
            <span lang={lang.code}>{lang.name}</span>
            {#if lang.code === language}
              <small>{t('language.firstLaunch.defaultBadge')}</small>
            {/if}
          </label>
        </li>
      {/each}
    </ul>
    <button type="button" class="primary" data-testid="first-done" onclick={() => onFinish(extra)}>
      {extra.length > 0 ? t('language.firstLaunch.done') : t('language.firstLaunch.skip')}
    </button>
  {/if}
</main>

<style>
  .first {
    max-width: 32rem;
    margin: 0 auto;
    padding: 2rem 1rem;
    min-height: 100dvh;
    background: var(--shell-bg);
    color: var(--shell-text);
  }
  h1 {
    margin: 0 0 0.5rem;
    font-size: 1.5rem;
  }
  .hint {
    margin: 0 0 1.5rem;
    color: var(--shell-muted);
  }
  .choices {
    list-style: none;
    margin: 0 0 1.5rem;
    padding: 0;
    display: grid;
    gap: 0.75rem;
  }
  .choice {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    min-height: 3.5rem;
    padding: 0.5rem 1rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
    background: var(--shell-surface);
    color: inherit;
    font: inherit;
    font-size: 1.1rem;
    text-align: left;
    cursor: pointer;
  }
  .choice[aria-pressed='true'] {
    border-color: var(--shell-accent);
    color: var(--shell-accent);
    font-weight: 600;
  }
  .choice input {
    width: 1.25rem;
    height: 1.25rem;
  }
  .choice small {
    margin-left: auto;
    color: var(--shell-muted);
  }
  .primary {
    min-height: 3rem;
    width: 100%;
    font: inherit;
    font-weight: 600;
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 2px solid var(--shell-accent);
    border-radius: 0.75rem;
    cursor: pointer;
  }
  .choice:focus-visible,
  .primary:focus-visible,
  .choice input:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
</style>

<script lang="ts">
  import { onMount } from 'svelte';
  import type { Translate } from '../../core/i18n';
  import type { PresetsApi } from '../../core/presets';
  import type { SettingsApi } from '../../core/settings';
  import type { SettingsHistoryApi } from '../../core/history';
  import { ShareError, applyShare, previewShare, type CheckedShare } from '../../core/sharing';

  interface Props {
    presets: PresetsApi;
    settings: SettingsApi;
    /** Registered tools: only these can be imported; names for the preview. */
    tools: readonly { id: string; nameKey: string }[];
    t: Translate;
    /** Link, fragment or file text to preview at once (e.g. the page's `#share=…`). */
    initialText?: string | undefined;
    onClose: () => void;
    /**
     * Settings history (T27): a safety snapshot of the settings and presets is taken before the
     * preset is added. Omitted when storage is not available.
     */
    history?: SettingsHistoryApi | undefined;
    /** Called with the new preset's id after a successful import. */
    onImported?: (id: string) => void;
  }
  let { presets, settings, tools, t, initialText, onClose, history, onImported }: Props = $props();

  let text = $state('');
  let checked: CheckedShare | undefined = $state();
  let name = $state('');
  let error = $state('');
  let done = $state(false);
  // A preset made by a newer settings version is loaded only when the user insists (T27).
  let newerInput: string | undefined = $state();

  const toolIds = $derived(tools.map((x) => x.id));
  const nameOf = (id: string) => {
    const tool = tools.find((x) => x.id === id);
    return tool ? t(tool.nameKey) : id;
  };

  async function preview(input: string, allowNewer = false) {
    error = '';
    checked = undefined;
    newerInput = undefined;
    try {
      checked = await previewShare(input, settings, toolIds, { allowNewer });
      name = checked.preview.name;
    } catch (e) {
      const code = e instanceof ShareError ? e.code : 'format';
      if (code === 'newer') newerInput = input;
      error = t(`sharing.import.error.${code}`);
    }
  }
  async function onFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      await preview(await file.text());
    } catch {
      error = t('sharing.import.error.format');
    }
  }
  async function confirm() {
    if (!checked || name.trim() === '') return;
    try {
      await history?.snapshot('import');
      const p = await applyShare(presets, checked, name);
      checked = undefined;
      done = true;
      onImported?.(p.id);
    } catch {
      error = t('sharing.import.error.save');
    }
  }

  onMount(() => {
    if (initialText) {
      text = initialText;
      void preview(initialText);
    }
  });
  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="import-title"
    tabindex="-1"
    data-testid="import-dialog"
    bind:this={dialog}
    onkeydown={(e) => e.key === 'Escape' && onClose()}
  >
    <h2 id="import-title">{t('sharing.import.title')}</h2>

    {#if done}
      <p role="status" data-testid="import-done">{t('sharing.import.done')}</p>
      <button type="button" data-testid="import-close" onclick={onClose}>
        {t('sharing.share.close')}
      </button>
    {:else}
      <form
        onsubmit={(e) => {
          e.preventDefault();
          void preview(text);
        }}
      >
        <label class="field">
          <span>{t('sharing.import.paste')}</span>
          <input data-testid="import-text" type="text" autocomplete="off" bind:value={text} />
        </label>
        <button type="submit" data-testid="import-preview" disabled={text.trim() === ''}>
          {t('sharing.import.pasteButton')}
        </button>
      </form>
      <label class="field">
        <span>{t('sharing.import.file')}</span>
        <input
          data-testid="import-file"
          type="file"
          accept=".json,application/json"
          onchange={(e) => void onFile(e)}
        />
      </label>

      {#if error}
        <p class="error" role="alert" data-testid="import-error">{error}</p>
      {/if}
      {#if newerInput !== undefined}
        <button
          type="button"
          data-testid="import-load-anyway"
          onclick={() => void preview(newerInput ?? '', true)}
        >
          {t('sharing.import.loadAnyway')}
        </button>
      {/if}

      {#if checked}
        {@const pv = checked.preview}
        <section aria-labelledby="import-preview-title" data-testid="import-preview-box">
          <h3 id="import-preview-title">{t('sharing.import.previewTitle')}</h3>
          <label class="field">
            <span>{t('sharing.import.name')}</span>
            <input data-testid="import-name" type="text" bind:value={name} />
          </label>
          <p class="hint">
            {t('sharing.import.tools')}:
            <span data-testid="import-tools">{pv.tools.map(nameOf).join(', ')}</span>
          </p>
          {#if pv.upgradedFrom !== undefined}
            <p class="hint" data-testid="import-upgraded">
              {t('sharing.import.upgraded', { from: pv.upgradedFrom, to: pv.schemaVersion })}
            </p>
          {/if}
          {#if pv.newer}
            <p class="hint" data-testid="import-newer-warning">
              {t('sharing.import.newerWarning')}
            </p>
          {/if}
          <p class="hint" data-testid="import-values">
            {t('sharing.import.values', { count: pv.entryCount })}
          </p>
          {#if pv.skippedCount > 0}
            <p class="hint" data-testid="import-skipped">
              {t('sharing.import.skipped', { count: pv.skippedCount })}
            </p>
          {/if}
          {#if pv.unknownTools.length > 0}
            <p class="hint" data-testid="import-unknown-tools">
              {t('sharing.import.unknownTools', { count: pv.unknownTools.length })}
            </p>
          {/if}
          <button
            type="button"
            data-testid="import-confirm"
            disabled={name.trim() === ''}
            onclick={() => void confirm()}>{t('sharing.import.confirm')}</button
          >
        </section>
      {/if}
      <button type="button" data-testid="import-cancel" onclick={onClose}>
        {t('sharing.import.cancel')}
      </button>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    overflow-y: auto;
    background: color-mix(in srgb, var(--shell-text) 35%, transparent);
    padding: 1rem;
  }
  .dialog {
    width: 100%;
    max-width: 32rem;
    background: var(--shell-surface);
    color: var(--shell-text);
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .dialog:focus-visible {
    outline: 2px solid var(--shell-accent);
  }
  h2 {
    margin: 0;
    font-size: 1.15rem;
  }
  h3 {
    margin: 0 0 0.4rem;
    font-size: 1rem;
  }
  form,
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    width: 100%;
  }
  input[type='text'],
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
    max-width: 100%;
    box-sizing: border-box;
  }
  input[type='text'] {
    width: 100%;
  }
  button {
    cursor: pointer;
    align-self: flex-start;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  input:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .hint {
    margin: 0;
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
  .error {
    margin: 0;
    color: var(--shell-error, var(--shell-text));
    font-weight: 600;
  }
</style>

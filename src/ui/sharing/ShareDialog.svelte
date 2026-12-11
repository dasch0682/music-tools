<script lang="ts">
  import { onMount } from 'svelte';
  import { BASE_PATH } from '../../core/deploy';
  import type { Translate } from '../../core/i18n';
  import { makeLink, type SharePayload } from '../../core/sharing';

  interface Props {
    payload: SharePayload;
    t: Translate;
    onClose: () => void;
    /** Base of the link; default: this page's origin + base path. */
    baseUrl?: string;
  }
  let { payload, t, onClose, baseUrl = `${window.location.origin}${BASE_PATH}` }: Props = $props();

  let link = $state('');
  let fits = $state(true);
  let ready = $state(false);
  let note = $state('');
  onMount(() => {
    void makeLink(payload, baseUrl).then((r) => {
      link = r.link;
      fits = r.fits;
      ready = true;
    });
  });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      note = t('sharing.share.copied');
    } catch {
      note = t('sharing.share.copyFailed');
    }
  }
  // The phone's share sheet (messages, mail…) when the browser has one (D31); else copy.
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  async function share() {
    try {
      await navigator.share({ title: payload.name, url: link });
    } catch (e) {
      // Closing the share sheet is not an error; anything else falls back to copying.
      if (!(e instanceof DOMException && e.name === 'AbortError')) await copy();
    }
  }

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
    aria-labelledby="share-title"
    tabindex="-1"
    data-testid="share-dialog"
    bind:this={dialog}
    onkeydown={(e) => e.key === 'Escape' && onClose()}
  >
    <h2 id="share-title">{t('sharing.share.title', { name: payload.name })}</h2>
    <p class="hint">{t('sharing.share.hint')}</p>
    {#if ready && fits}
      <label class="field">
        <span>{t('sharing.share.link')}</span>
        <input
          data-testid="share-link"
          type="text"
          readonly
          value={link}
          onfocus={(e) => e.currentTarget.select()}
        />
      </label>
      <div class="actions">
        {#if canShare}
          <button type="button" data-testid="share-send" onclick={() => void share()}>
            {t('sharing.share.send')}
          </button>
        {/if}
        <button type="button" data-testid="share-copy" onclick={() => void copy()}>
          {t('sharing.share.copy')}
        </button>
      </div>
    {:else if ready}
      <p class="hint" data-testid="share-too-long">{t('sharing.share.tooLong')}</p>
    {/if}
    {#if note}
      <p class="hint" role="status" data-testid="share-note">{note}</p>
    {/if}
    <div class="actions">
      <button type="button" data-testid="share-close" onclick={onClose}>
        {t('sharing.share.close')}
      </button>
    </div>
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
    overflow-wrap: anywhere;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  input,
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
  button {
    cursor: pointer;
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
</style>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import type { Translate } from '../../core/i18n';
  import {
    ageDays,
    deletableChosen,
    isDataError,
    isDeletable,
    largest,
    selectedBytes,
    unusedDays,
    unusedOverMonth,
    type DataId,
    type DataInfo,
    type DataSpace,
    type StorageApi,
  } from '../../core/storage';
  import StorageBar from './StorageBar.svelte';

  interface Props {
    storage: Pick<StorageApi, 'dataSpace' | 'listData' | 'deleteData' | 'getData'>;
    t: Translate;
    onClose: () => void;
    /** Clock (ms since epoch); tests inject one. */
    now?: (() => number) | undefined;
    /** Object URL for listening; defaults to the browser's. */
    createUrl?: ((blob: Blob) => string) | undefined;
    revokeUrl?: ((url: string) => void) | undefined;
  }
  let { storage, t, onClose, now, createUrl, revokeUrl }: Props = $props();

  type Tab = 'unused' | 'largest';
  let tab: Tab = $state('unused');
  let all: DataInfo[] = $state.raw([]);
  let space: DataSpace | undefined = $state.raw();
  let loaded = $state(false);
  let loadError = $state(false);
  const chosen = new SvelteSet<DataId>();
  let confirming = $state(false);
  let busy = $state(false);
  let message = $state('');
  let messageKind: 'done' | 'error' | '' = $state('');
  let clock = $state(Date.now());

  const unusedList = $derived(unusedOverMonth(all, clock));
  const largestList = $derived(largest(all));
  const shown = $derived(tab === 'unused' ? unusedList : largestList);
  const chosenBytes = $derived(selectedBytes(all, chosen));
  const chosenIds = $derived(deletableChosen(all, chosen));
  const mb = (bytes: number) =>
    bytes < 1_048_576 ? (bytes / 1_048_576).toFixed(2) : (bytes / 1_048_576).toFixed(1);

  async function refresh() {
    loadError = false;
    try {
      const [list, sp] = await Promise.all([storage.listData(), storage.dataSpace()]);
      clock = (now ?? Date.now)();
      all = list;
      space = sp;
      // Forget choices that are gone or no longer deletable.
      for (const id of [...chosen]) {
        if (!list.some((d) => d.id === id && isDeletable(d))) chosen.delete(id);
      }
    } catch {
      loadError = true;
    } finally {
      loaded = true;
    }
  }
  void refresh();

  function toggle(id: DataId, on: boolean) {
    if (on) chosen.add(id);
    else chosen.delete(id);
    confirming = false;
    message = '';
  }
  function setTab(next: Tab) {
    tab = next;
    confirming = false;
    stopListening();
  }

  // Listen: one file at a time, through an object URL that is released when it stops.
  let listening: DataId | undefined = $state();
  let listenUrl: string | undefined = $state();
  let listenFailed: DataId | undefined = $state();
  function stopListening() {
    if (listenUrl) (revokeUrl ?? ((u: string) => URL.revokeObjectURL(u)))(listenUrl);
    listenUrl = undefined;
    listening = undefined;
  }
  async function toggleListen(info: DataInfo) {
    if (listening === info.id) {
      stopListening();
      return;
    }
    stopListening();
    listenFailed = undefined;
    try {
      const found = await storage.getData(info.id);
      if (!found) {
        listenFailed = info.id;
        return;
      }
      listenUrl = (createUrl ?? ((b: Blob) => URL.createObjectURL(b)))(found.blob);
      listening = info.id;
    } catch {
      listenFailed = info.id;
    }
  }
  onDestroy(stopListening);

  async function confirmDelete() {
    const ids = chosenIds;
    if (ids.length === 0) return;
    const bytes = chosenBytes;
    busy = true;
    message = '';
    try {
      if (listening && ids.includes(listening)) stopListening();
      await storage.deleteData(ids, { confirmed: true });
      messageKind = 'done';
      message = t('cleanup.deleted', { count: ids.length, size: mb(bytes) });
      chosen.clear();
    } catch (e) {
      messageKind = 'error';
      // The store refuses all or none: nothing was deleted.
      message = t(isDataError(e, 'in-use') ? 'cleanup.error.inUse' : 'cleanup.error.failed');
    } finally {
      confirming = false;
      busy = false;
      await refresh();
    }
  }

  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }
  const typeLabel = (info: DataInfo) => info.mimeType || t('cleanup.row.unknownType');
  const shortId = (id: string) => (id.length > 14 ? `${id.slice(0, 14)}…` : id);
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="cleanup-title"
    tabindex="-1"
    data-testid="cleanup-helper"
    bind:this={dialog}
    onkeydown={onKey}
  >
    <header>
      <h2 id="cleanup-title">{t('cleanup.title')}</h2>
      <button type="button" data-testid="cleanup-close" onclick={onClose}
        >{t('cleanup.close')}</button
      >
    </header>
    <p class="hint">{t('cleanup.intro')}</p>

    {#if space}
      <StorageBar {space} {t} />
    {/if}

    <div class="tabs" role="tablist" aria-label={t('cleanup.title')}>
      <button
        type="button"
        role="tab"
        id="cleanup-tab-unused"
        aria-selected={tab === 'unused'}
        aria-controls="cleanup-panel"
        data-testid="cleanup-tab-unused"
        onclick={() => setTab('unused')}>{t('cleanup.tab.unused')}</button
      >
      <button
        type="button"
        role="tab"
        id="cleanup-tab-largest"
        aria-selected={tab === 'largest'}
        aria-controls="cleanup-panel"
        data-testid="cleanup-tab-largest"
        onclick={() => setTab('largest')}>{t('cleanup.tab.largest')}</button
      >
    </div>

    <div id="cleanup-panel" role="tabpanel" aria-labelledby={`cleanup-tab-${tab}`}>
      <p class="hint" data-testid="cleanup-tab-hint">
        {t(tab === 'unused' ? 'cleanup.unused.hint' : 'cleanup.largest.hint')}
      </p>
      {#if loadError}
        <p role="alert" data-testid="cleanup-load-error">{t('cleanup.error.load')}</p>
      {:else if !loaded}
        <p>{t('cleanup.loading')}</p>
      {:else if shown.length === 0}
        <p data-testid="cleanup-empty">
          {t(tab === 'unused' ? 'cleanup.unused.empty' : 'cleanup.largest.empty')}
        </p>
      {:else}
        <ul class="rows" data-testid="cleanup-list">
          {#each shown as info (info.id)}
            {@const deletable = isDeletable(info)}
            <li class="row" data-testid="cleanup-row" data-id={info.id} data-used={info.used}>
              {#if deletable}
                <input
                  type="checkbox"
                  data-testid="cleanup-check"
                  aria-label={t('cleanup.row.select', {
                    type: typeLabel(info),
                    size: mb(info.size),
                  })}
                  checked={chosen.has(info.id)}
                  onchange={(e) => toggle(info.id, e.currentTarget.checked)}
                />
              {:else}
                <span class="nocheck" aria-hidden="true"></span>
              {/if}
              <div class="what">
                <strong>{typeLabel(info)}</strong>
                <span class="meta">
                  <span data-testid="cleanup-size"
                    >{t('cleanup.row.size', { size: mb(info.size) })}</span
                  >
                  ·
                  <span data-testid="cleanup-age"
                    >{info.used
                      ? t('cleanup.row.age', { days: ageDays(info, clock) })
                      : t('cleanup.row.unusedFor', { days: unusedDays(info, clock) })}</span
                  >
                  · <span class="id">{shortId(info.id)}</span>
                </span>
                {#if info.used}
                  <span class="state" data-testid="cleanup-used"
                    >{t('cleanup.row.used', { count: info.pointers })}</span
                  >
                {:else if info.temporary}
                  <span class="state" data-testid="cleanup-busy">{t('cleanup.row.temporary')}</span>
                {/if}
                {#if listenFailed === info.id}
                  <span class="state" role="alert">{t('cleanup.row.listenFailed')}</span>
                {/if}
                {#if listening === info.id && listenUrl}
                  <audio controls autoplay src={listenUrl} data-testid="cleanup-audio"></audio>
                {/if}
              </div>
              {#if info.mimeType.startsWith('audio/')}
                <button
                  type="button"
                  data-testid="cleanup-listen"
                  aria-pressed={listening === info.id}
                  onclick={() => void toggleListen(info)}
                  >{listening === info.id ? t('cleanup.row.stop') : t('cleanup.row.listen')}</button
                >
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    {#if message}
      <p role="status" class="message" data-kind={messageKind} data-testid="cleanup-message">
        {message}
      </p>
    {/if}

    {#if confirming}
      <div
        class="confirm"
        role="alertdialog"
        aria-labelledby="cleanup-confirm-text"
        data-testid="cleanup-confirm"
      >
        <p id="cleanup-confirm-text">
          {t('cleanup.confirm.text', { count: chosenIds.length, size: mb(chosenBytes) })}
        </p>
        <div class="actions">
          <button
            type="button"
            data-testid="cleanup-confirm-yes"
            disabled={busy}
            onclick={() => void confirmDelete()}>{t('cleanup.confirm.yes')}</button
          >
          <button
            type="button"
            data-testid="cleanup-confirm-no"
            disabled={busy}
            onclick={() => (confirming = false)}>{t('cleanup.confirm.no')}</button
          >
        </div>
      </div>
    {:else}
      <div class="actions">
        <button
          type="button"
          class="danger"
          data-testid="cleanup-delete"
          disabled={chosenIds.length === 0 || busy}
          onclick={() => (confirming = true)}
          >{t('cleanup.delete', { size: mb(chosenBytes) })}</button
        >
      </div>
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
    max-width: 40rem;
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
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  p {
    margin: 0;
  }
  .hint {
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.75rem;
    cursor: pointer;
  }
  button:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .tabs {
    display: flex;
    gap: 0.25rem;
    flex-wrap: wrap;
  }
  .tabs button[aria-selected='true'] {
    border-color: var(--shell-accent);
    border-width: 2px;
    font-weight: 700;
  }
  .rows {
    list-style: none;
    margin: 0.5rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .row {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.5rem;
  }
  .row input[type='checkbox'],
  .nocheck {
    flex: none;
    width: 1.5rem;
    height: 1.5rem;
    margin: 0.25rem 0 0;
  }
  .what {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  .meta {
    color: var(--shell-muted);
    font-size: 0.875rem;
    overflow-wrap: anywhere;
  }
  .state {
    font-size: 0.875rem;
    font-weight: 600;
  }
  audio {
    width: 100%;
  }
  .message[data-kind='error'] {
    font-weight: 700;
  }
  .confirm {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    border: 2px solid var(--shell-accent);
    border-radius: 0.5rem;
    padding: 0.75rem;
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
</style>

<script lang="ts">
  import { onMount } from 'svelte';
  import type { Translate } from '../../core/i18n';
  import type { HistoryItem, SettingsHistoryApi } from '../../core/history';
  import { NewerVersionError, type PreparedLoad } from '../../core/schema';
  import DialogFrame from './DialogFrame.svelte';
  import { noticeText } from './notices';

  interface Props {
    history: SettingsHistoryApi;
    t: Translate;
    onClose: () => void;
  }
  let { history, t, onClose }: Props = $props();

  let items: HistoryItem[] = $state.raw([]);
  onMount(() => history.subscribe((list) => (items = list)));

  let editing: string | undefined = $state();
  let editName = $state('');
  let editComment = $state('');
  let deleting: string | undefined = $state();
  let newerFor: string | undefined = $state();
  let went: PreparedLoad | undefined = $state.raw();
  let error = $state('');
  let busy = $state(false);

  const named = $derived(items.filter((i) => i.kind === 'named'));
  const safety = $derived(items.filter((i) => i.kind === 'safety'));
  const when = (ms: number) => new Date(ms).toLocaleString();

  async function run(fn: () => Promise<void>) {
    busy = true;
    error = '';
    try {
      await fn();
    } catch {
      error = t('history.error.save');
    } finally {
      busy = false;
    }
  }

  const goBack = (id: string, allowNewer = false) =>
    run(async () => {
      went = undefined;
      newerFor = undefined;
      try {
        went = await history.goBack(id, { allowNewer });
      } catch (e) {
        if (e instanceof NewerVersionError) newerFor = id;
        else throw e;
      }
    });

  function startEdit(item: HistoryItem) {
    editing = item.id;
    editName = item.name ?? '';
    editComment = item.comment ?? '';
  }
  const saveEdit = (id: string) =>
    run(async () => {
      await history.edit(id, { name: editName, comment: editComment });
      editing = undefined;
    });
  const remove = (id: string) =>
    run(async () => {
      await history.remove(id);
      deleting = undefined;
    });
</script>

{#snippet row(item: HistoryItem)}
  <li class="item" data-testid="hm-item" data-kind={item.kind} data-id={item.id}>
    {#if editing === item.id}
      <label class="field">
        <span>{t('history.load.name')}</span>
        <input data-testid="hm-edit-name" type="text" bind:value={editName} />
      </label>
      <label class="field">
        <span>{t('history.load.comment')}</span>
        <input data-testid="hm-edit-comment" type="text" bind:value={editComment} />
      </label>
      <div class="row">
        <button
          type="button"
          data-testid="hm-edit-save"
          disabled={busy || editName.trim() === ''}
          onclick={() => void saveEdit(item.id)}>{t('history.manager.save')}</button
        >
        <button type="button" data-testid="hm-edit-cancel" onclick={() => (editing = undefined)}>
          {t('history.manager.cancel')}
        </button>
      </div>
    {:else}
      <p class="title" data-testid="hm-title">
        {item.kind === 'named' ? item.name : t(`history.reason.${item.reason ?? 'accept'}`)}
      </p>
      {#if item.comment}
        <p class="hint" data-testid="hm-comment">{item.comment}</p>
      {/if}
      <p class="hint" data-testid="hm-meta">
        {when(item.createdAt)} ·
        {t('history.manager.versions', { version: item.schemaVersion, app: item.appVersion })} ·
        {t('history.manager.counts', { values: item.entryCount, presets: item.presetCount })}
      </p>
      {#if deleting === item.id}
        <p class="warning" role="alert">{t('history.manager.deleteAsk')}</p>
        <div class="row">
          <button
            type="button"
            data-testid="hm-delete-confirm"
            disabled={busy}
            onclick={() => void remove(item.id)}>{t('history.manager.delete')}</button
          >
          <button
            type="button"
            data-testid="hm-delete-cancel"
            onclick={() => (deleting = undefined)}
          >
            {t('history.manager.cancel')}
          </button>
        </div>
      {:else}
        <div class="row">
          <button
            type="button"
            data-testid="hm-back"
            disabled={busy}
            onclick={() => void goBack(item.id)}>{t('history.manager.goBack')}</button
          >
          {#if item.kind === 'named'}
            <button type="button" data-testid="hm-edit" onclick={() => startEdit(item)}>
              {t('history.manager.edit')}
            </button>
          {/if}
          <button type="button" data-testid="hm-delete" onclick={() => (deleting = item.id)}>
            {t('history.manager.delete')}
          </button>
        </div>
      {/if}
      {#if newerFor === item.id}
        <p class="warning" role="alert" data-testid="hm-newer">{t('history.manager.newer')}</p>
        <button
          type="button"
          data-testid="hm-back-anyway"
          disabled={busy}
          onclick={() => void goBack(item.id, true)}>{t('history.file.loadAnyway')}</button
        >
      {/if}
    {/if}
  </li>
{/snippet}

<DialogFrame title={t('history.manager.title')} testid="hm-dialog" onEscape={onClose}>
  <p class="hint" data-testid="hm-scope">{t('history.manager.scope')}</p>

  <section aria-labelledby="hm-named-title">
    <h3 id="hm-named-title">{t('history.manager.named')}</h3>
    {#if named.length === 0}
      <p class="hint" data-testid="hm-named-empty">{t('history.manager.namedEmpty')}</p>
    {:else}
      <ul class="list" data-testid="hm-named">
        {#each named as item (item.id)}{@render row(item)}{/each}
      </ul>
    {/if}
  </section>

  <section aria-labelledby="hm-safety-title">
    <h3 id="hm-safety-title">{t('history.manager.safety')}</h3>
    <p class="hint">{t('history.manager.safetyHint', { count: 10 })}</p>
    {#if safety.length === 0}
      <p class="hint" data-testid="hm-safety-empty">{t('history.manager.safetyEmpty')}</p>
    {:else}
      <ul class="list" data-testid="hm-safety">
        {#each safety as item (item.id)}{@render row(item)}{/each}
      </ul>
    {/if}
  </section>

  {#if went}
    <div role="status" data-testid="hm-went">
      <p>{t('history.manager.went')}</p>
      {#if went.notices.length > 0}
        <ul class="notices" data-testid="hm-went-notices">
          {#each went.notices as n, i (i)}
            <li data-kind={n.kind}>{noticeText(t, n)}</li>
          {/each}
        </ul>
      {/if}
    </div>
  {/if}
  {#if error}
    <p class="error" role="alert" data-testid="hm-error">{error}</p>
  {/if}
  <button type="button" data-testid="hm-close" onclick={onClose}>{t('history.close')}</button>
</DialogFrame>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: stretch;
  }
  h3 {
    margin: 0;
    font-size: 1rem;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .item {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .title {
    margin: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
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
    overflow-wrap: anywhere;
  }
  .notices {
    margin: 0;
    padding-left: 1.25rem;
    font-size: 0.875rem;
  }
  .warning {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--shell-border);
    border-left-width: 4px;
    border-radius: 0.5rem;
    font-weight: 600;
  }
  .error {
    margin: 0;
    color: var(--shell-error, var(--shell-text));
    font-weight: 600;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
</style>

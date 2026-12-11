<script lang="ts">
  import { onMount } from 'svelte';
  import type { Translate } from '../../core/i18n';
  import type { Preset, PresetsApi } from '../../core/presets';
  import type { SettingsApi } from '../../core/settings';
  import { buildPresetPayload, type SharePayload } from '../../core/sharing';
  import { ShareDialog } from '../sharing';

  /**
   * Memories (SPEC §13 D31): a snapshot of every tool's values, recalled in one tap. Stored as
   * presets with every tool; "Memorize" copies from the tools, "Recall" copies back.
   */
  interface Props {
    api: PresetsApi;
    settings: SettingsApi;
    /** Every registered tool, in tab order: a memory records them all. */
    tools: readonly { id: string; nameKey: string }[];
    t: Translate;
    /** Name of the memory recalled last, marked in the list. */
    recalled?: string | undefined;
    /** Called after a memory was recalled, so the tools reload its values. */
    onRecalled?: (name: string) => void;
    onClose: () => void;
  }
  let { api, settings, tools, t, recalled, onRecalled, onClose }: Props = $props();

  let presets: Preset[] = $state([]);
  onMount(() => api.subscribe((list) => (presets = list)));

  let error = $state('');
  let done = $state('');
  async function run(job: () => Promise<unknown>, message = '') {
    error = '';
    done = '';
    try {
      await job();
      done = message;
    } catch {
      error = t('presets.error');
    }
  }

  // Memorize form.
  let name = $state('');
  const canSave = $derived(name.trim() !== '');
  async function save() {
    if (!canSave) return;
    const saved = name.trim();
    await run(
      async () => {
        await api.saveAs({ name, toolIds: tools.map((x) => x.id), source: { kind: 'all' } });
        name = '';
      },
      t('presets.saved', { name: saved }),
    );
  }
  async function recall(p: Preset) {
    await run(() => api.recall(p.id));
    if (!error) {
      onRecalled?.(p.name);
      onClose();
    }
  }

  // Row actions. `editing` = rename in progress, `deleting` = waiting for the confirmation.
  let editing: string | undefined = $state();
  let editName = $state('');
  let deleting: string | undefined = $state();
  function startRename(p: Preset) {
    editing = p.id;
    editName = p.name;
    deleting = undefined;
  }
  async function commitRename(id: string) {
    if (editName.trim() === '') return;
    await run(() => api.rename(id, editName));
    editing = undefined;
  }
  async function confirmDelete(id: string) {
    deleting = undefined;
    await run(() => api.remove(id));
  }

  // Sharing (T08, D31): a link to a memory.
  let sharing: SharePayload | undefined = $state();

  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="presets-title"
    tabindex="-1"
    data-testid="presets-screen"
    bind:this={dialog}
    onkeydown={onKey}
  >
    <header>
      <h2 id="presets-title">{t('presets.title')}</h2>
      <button type="button" data-testid="presets-close" onclick={onClose}
        >{t('presets.close')}</button
      >
    </header>

    <section aria-labelledby="presets-save-title">
      <h3 id="presets-save-title">{t('presets.save.title')}</h3>
      <p class="hint">{t('presets.save.hint')}</p>
      <form
        onsubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label class="field">
          <span>{t('presets.save.name')}</span>
          <input data-testid="preset-name" type="text" bind:value={name} autocomplete="off" />
        </label>
        <button type="submit" data-testid="preset-save" disabled={!canSave}
          >{t('presets.save.button')}</button
        >
      </form>
      {#if done}
        <p class="hint" role="status" data-testid="presets-done">{done}</p>
      {/if}
    </section>

    <section aria-labelledby="presets-list-title">
      <h3 id="presets-list-title">{t('presets.list.title')}</h3>
      {#if error}
        <p class="error" role="alert" data-testid="presets-error">{error}</p>
      {/if}
      {#if presets.length === 0}
        <p class="hint" data-testid="presets-empty">{t('presets.list.empty')}</p>
      {:else}
        <ul class="rows" data-testid="presets-list">
          {#each presets as p, i (p.id)}
            <li class="row" data-testid={`preset-row-${p.id}`}>
              {#if editing === p.id}
                <form
                  class="inline"
                  onsubmit={(e) => {
                    e.preventDefault();
                    void commitRename(p.id);
                  }}
                >
                  <input
                    data-testid="preset-rename-input"
                    type="text"
                    aria-label={t('presets.row.newName')}
                    bind:value={editName}
                  />
                  <button
                    type="submit"
                    data-testid="preset-rename-ok"
                    disabled={editName.trim() === ''}>{t('presets.row.ok')}</button
                  >
                  <button type="button" onclick={() => (editing = undefined)}
                    >{t('presets.row.cancel')}</button
                  >
                </form>
              {:else}
                <button
                  type="button"
                  class="pname"
                  data-testid={`preset-recall-${p.id}`}
                  aria-current={p.name === recalled ? 'true' : undefined}
                  onclick={() => void recall(p)}
                  ><strong>{p.name}</strong>
                  <span class="hint">{t('presets.row.recall')}</span></button
                >
              {/if}
              {#if deleting === p.id}
                <div class="actions">
                  <span>{t('presets.row.deleteAsk', { name: p.name })}</span>
                  <button
                    type="button"
                    data-testid={`preset-delete-yes-${p.id}`}
                    onclick={() => void confirmDelete(p.id)}>{t('presets.row.deleteYes')}</button
                  >
                  <button type="button" onclick={() => (deleting = undefined)}
                    >{t('presets.row.cancel')}</button
                  >
                </div>
              {:else}
                <div class="actions">
                  <button
                    type="button"
                    data-testid={`preset-up-${p.id}`}
                    disabled={i === 0}
                    aria-label={t('presets.row.up', { name: p.name })}
                    title={t('presets.row.up', { name: p.name })}
                    onclick={() => void run(() => api.move(p.id, i - 1))}>↑</button
                  >
                  <button
                    type="button"
                    data-testid={`preset-down-${p.id}`}
                    disabled={i === presets.length - 1}
                    aria-label={t('presets.row.down', { name: p.name })}
                    title={t('presets.row.down', { name: p.name })}
                    onclick={() => void run(() => api.move(p.id, i + 1))}>↓</button
                  >
                  <button
                    type="button"
                    data-testid={`preset-update-${p.id}`}
                    onclick={() =>
                      void run(() => api.update(p.id), t('presets.updated', { name: p.name }))}
                    >{t('presets.row.update')}</button
                  >
                  <button
                    type="button"
                    data-testid={`preset-share-${p.id}`}
                    onclick={() => (sharing = buildPresetPayload(settings, p))}
                    >{t('sharing.share.button')}</button
                  >
                  <button
                    type="button"
                    data-testid={`preset-rename-${p.id}`}
                    onclick={() => startRename(p)}>{t('presets.row.rename')}</button
                  >
                  <button
                    type="button"
                    data-testid={`preset-delete-${p.id}`}
                    onclick={() => {
                      deleting = p.id;
                      editing = undefined;
                    }}>{t('presets.row.delete')}</button
                  >
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  </div>
</div>

{#if sharing}
  <ShareDialog payload={sharing} {t} onClose={() => (sharing = undefined)} />
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 10;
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
    gap: 1rem;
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
  h3 {
    margin: 0 0 0.4rem;
    font-size: 1rem;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    align-items: flex-start;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    width: 100%;
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .pname {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-height: 44px;
    text-align: left;
    overflow-wrap: anywhere;
  }
  .pname[aria-current='true'] {
    border-color: var(--shell-accent);
  }
  .inline {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    margin-left: auto;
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
  .inline input[type='text'] {
    width: auto;
    flex: 1 1 10rem;
  }
  button {
    cursor: pointer;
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
    margin: 0 0 0.5rem;
    color: var(--shell-error, var(--shell-text));
    font-weight: 600;
  }
</style>

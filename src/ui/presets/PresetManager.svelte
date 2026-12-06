<script lang="ts">
  import { onMount } from 'svelte';
  import type { Translate } from '../../core/i18n';
  import type { Preset, PresetSource, PresetsApi } from '../../core/presets';
  import type { SettingsApi } from '../../core/settings';
  import { buildPayload, buildPresetPayload, type SharePayload } from '../../core/sharing';
  import { ImportDialog, ShareDialog } from '../sharing';
  import { defaultPreset } from '../shell/settings';

  interface Props {
    api: PresetsApi;
    settings: SettingsApi;
    /** Every registered tool (names for the checkboxes), in "All tools" order. */
    tools: readonly { id: string; nameKey: string }[];
    /** Where "Save as preset" copies from: All tools, or the preset being used. */
    source: PresetSource;
    /** Tools of the current view; ticked by default in the save form. */
    currentToolIds: readonly string[];
    t: Translate;
    onClose: () => void;
  }
  let { api, settings, tools, source, currentToolIds, t, onClose }: Props = $props();

  let presets: Preset[] = $state([]);
  onMount(() => api.subscribe((list) => (presets = list)));

  // svelte-ignore state_referenced_locally
  let defaultId = $state(settings.get(defaultPreset));
  // Only an existing preset can be the default; anything else means "show the launch screen".
  const defaultValue = $derived(presets.some((p) => p.id === defaultId) ? defaultId : '');
  function pickDefault(id: string) {
    defaultId = id;
    void settings.set(defaultPreset, 'app', id);
  }

  let error = $state('');
  async function run(job: () => Promise<unknown>) {
    error = '';
    try {
      await job();
    } catch {
      error = t('presets.error');
    }
  }

  // Save form.
  let name = $state('');
  // svelte-ignore state_referenced_locally
  let picked = $state<string[]>(currentToolIds.length > 0 ? [...currentToolIds] : []);
  const sourceName = $derived(
    source.kind === 'all' ? '' : (presets.find((p) => p.id === source.id)?.name ?? ''),
  );
  const canSave = $derived(name.trim() !== '' && picked.length > 0);
  async function save() {
    if (!canSave) return;
    const toolIds = tools.filter((tool) => picked.includes(tool.id)).map((tool) => tool.id);
    await run(async () => {
      await api.saveAs({ name, toolIds, source });
      name = '';
    });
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
    await run(async () => {
      await api.remove(id);
      if (settings.get(defaultPreset) === id) await settings.set(defaultPreset, 'app', '');
      if (defaultId === id) defaultId = '';
    });
  }

  // Sharing (T08): link / file export of a preset or of the current configuration, and import.
  let sharing: SharePayload | undefined = $state();
  let importing = $state(false);
  function shareCurrent() {
    const name = source.kind === 'all' ? t('shell.launch.allTools') : sourceName;
    sharing = buildPayload(settings, {
      name,
      toolIds:
        picked.length > 0
          ? tools.filter((x) => picked.includes(x.id)).map((x) => x.id)
          : [...currentToolIds],
      source,
    });
  }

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
      <p class="hint">
        {source.kind === 'all'
          ? t('presets.save.fromAll')
          : t('presets.save.fromPreset', { name: sourceName })}
      </p>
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
        <fieldset>
          <legend>{t('presets.save.tools')}</legend>
          {#each tools as tool (tool.id)}
            <label class="check">
              <input
                type="checkbox"
                data-testid={`preset-tool-${tool.id}`}
                value={tool.id}
                bind:group={picked}
              />
              <span>{t(tool.nameKey)}</span>
            </label>
          {/each}
        </fieldset>
        <button type="submit" data-testid="preset-save" disabled={!canSave}
          >{t('presets.save.button')}</button
        >
      </form>
      <div class="actions left">
        <button
          type="button"
          data-testid="share-current"
          disabled={picked.length === 0}
          onclick={shareCurrent}>{t('sharing.share.current')}</button
        >
        <button type="button" data-testid="import-open" onclick={() => (importing = true)}
          >{t('sharing.import.button')}</button
        >
      </div>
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
                <strong class="pname">{p.name}</strong>
                <span class="hint">{t('shell.launch.toolCount', { count: p.toolIds.length })}</span>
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
                    data-testid={`preset-duplicate-${p.id}`}
                    onclick={() =>
                      void run(() =>
                        api.duplicate(p.id, t('presets.row.copyName', { name: p.name })),
                      )}>{t('presets.row.duplicate')}</button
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

    <section aria-labelledby="presets-default-title">
      <h3 id="presets-default-title">{t('presets.default.title')}</h3>
      <label class="field">
        <span class="hint">{t('presets.default.hint')}</span>
        <select
          data-testid="preset-default"
          value={defaultValue}
          onchange={(e) => pickDefault(e.currentTarget.value)}
        >
          <option value="">{t('presets.default.none')}</option>
          {#each presets as p (p.id)}
            <option value={p.id}>{p.name}</option>
          {/each}
        </select>
      </label>
    </section>
  </div>
</div>

{#if sharing}
  <ShareDialog payload={sharing} {t} onClose={() => (sharing = undefined)} />
{/if}
{#if importing}
  <ImportDialog presets={api} {settings} {tools} {t} onClose={() => (importing = false)} />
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
  fieldset {
    margin: 0;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    width: 100%;
    box-sizing: border-box;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.5rem;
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
    overflow-wrap: anywhere;
  }
  .inline {
    flex-direction: row;
    flex-wrap: wrap;
    align-items: center;
  }
  .actions.left {
    margin-left: 0;
    margin-top: 0.5rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem;
    margin-left: auto;
  }
  input[type='text'],
  select,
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
  input[type='checkbox'] {
    width: 1.25rem;
    height: 1.25rem;
  }
  button {
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  input:focus-visible,
  select:focus-visible,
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

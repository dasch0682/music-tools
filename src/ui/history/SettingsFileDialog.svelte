<script lang="ts">
  import { onMount } from 'svelte';
  import type { Translate } from '../../core/i18n';
  import type { HistoryItem, SettingsHistoryApi } from '../../core/history';
  import {
    NewerVersionError,
    SettingsFileError,
    parseSettingsFile,
    settingsFileName,
    settingsFileText,
    SETTINGS_FILE_TYPE,
    type PreparedLoad,
    type SettingsDoc,
  } from '../../core/schema';
  import DialogFrame from './DialogFrame.svelte';
  import { noticeText, readText } from './notices';

  interface Props {
    history: SettingsHistoryApi;
    t: Translate;
    onClose: () => void;
    /** Opens the history manager. */
    onHistory: () => void;
    /** Hands the settings file to the user (default: browser download). */
    saveFile?: ((file: Blob, name: string) => void) | undefined;
  }
  let { history, t, onClose, onHistory, saveFile }: Props = $props();

  function download(file: Blob, name: string) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  let saved = $state('');
  let error = $state('');
  let busy = $state(false);
  // The file as read, and what is known about it.
  let doc: SettingsDoc | undefined = $state.raw();
  let load: PreparedLoad | undefined = $state.raw();
  let refused: { version: number; appVersion: string | undefined } | undefined = $state();
  let choice: 'accept' | 'keep' = $state('accept');
  let name = $state('');
  let comment = $state('');
  let done: 'accept' | 'keep' | 'undo' | undefined = $state();
  let undoable: HistoryItem | undefined = $state.raw();

  onMount(() =>
    history.subscribe(() => {
      undoable = history.undoable();
    }),
  );

  function save() {
    error = '';
    saved = '';
    try {
      const file = new Blob([settingsFileText(history.exportFile())], { type: SETTINGS_FILE_TYPE });
      const fileName = settingsFileName();
      (saveFile ?? download)(file, fileName);
      saved = fileName;
    } catch {
      error = t('history.file.error.create');
    }
  }

  function check(source: SettingsDoc, allowNewer: boolean) {
    try {
      load = history.prepare(source, { allowNewer });
      refused = undefined;
    } catch (e) {
      if (!(e instanceof NewerVersionError)) throw e;
      load = undefined;
      refused = { version: e.fileSchemaVersion, appVersion: e.fileAppVersion };
    }
  }

  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    // So that choosing the same file again (after changing it, or to retry) fires again.
    const readable = await readText(file).catch(() => undefined);
    input.value = '';
    error = '';
    done = undefined;
    doc = undefined;
    load = undefined;
    refused = undefined;
    try {
      if (readable === undefined) throw new SettingsFileError('format', 'Cannot read');
      doc = parseSettingsFile(readable);
      name = file.name.replace(/\.mustrain-settings\.json$|\.json$/, '');
      check(doc, false);
    } catch (err) {
      doc = undefined;
      error = t(
        err instanceof SettingsFileError && err.code === 'format-version'
          ? 'history.file.error.formatVersion'
          : 'history.file.error.format',
      );
    }
  }

  async function apply() {
    if (!load) return;
    busy = true;
    error = '';
    try {
      if (choice === 'keep') {
        await history.keep(load, { name, comment });
      } else {
        await history.accept(load);
      }
      done = choice;
      load = undefined;
      doc = undefined;
    } catch {
      error = t('history.error.save');
    } finally {
      busy = false;
    }
  }

  async function undo() {
    busy = true;
    error = '';
    try {
      await history.undo();
      done = 'undo';
    } catch {
      error = t('history.error.save');
    } finally {
      busy = false;
    }
  }
</script>

<DialogFrame title={t('history.file.title')} testid="sf-dialog" onEscape={onClose}>
  <p class="hint" data-testid="sf-scope">{t('history.file.scope')}</p>

  <section aria-labelledby="sf-save-title">
    <h3 id="sf-save-title">{t('history.file.save.title')}</h3>
    <p class="hint">{t('history.file.save.hint')}</p>
    <button type="button" data-testid="sf-save" onclick={save}>
      {t('history.file.save.button')}
    </button>
    {#if saved}
      <p class="hint" role="status" data-testid="sf-saved">
        {t('history.file.save.done', { name: saved })}
      </p>
    {/if}
  </section>

  <section aria-labelledby="sf-load-title">
    <h3 id="sf-load-title">{t('history.file.load.title')}</h3>
    <p class="hint">{t('history.file.load.hint')}</p>
    <label class="field">
      <span>{t('history.file.load.file')}</span>
      <input
        data-testid="sf-file"
        type="file"
        accept=".json,application/json"
        onchange={(e) => void onFile(e)}
      />
    </label>

    {#if refused}
      <p class="warning" role="alert" data-testid="sf-refused">
        {t('history.file.refused', { version: refused.version })}
      </p>
      <button type="button" data-testid="sf-load-anyway" onclick={() => doc && check(doc, true)}>
        {t('history.file.loadAnyway')}
      </button>
    {/if}

    {#if load}
      <p class="hint" data-testid="sf-versions">
        {t('history.file.versions', {
          version: load.fromVersion,
          app: load.fileAppVersion ?? t('history.file.unknownApp'),
        })}
      </p>
      {#if load.notices.length > 0}
        <ul class="notices" data-testid="sf-notices">
          {#each load.notices as n, i (i)}
            <li data-kind={n.kind}>{noticeText(t, n)}</li>
          {/each}
        </ul>
      {/if}
      <p class="hint" data-testid="sf-summary">
        {t('history.load.summary', {
          values: load.state.entries.length,
          presets: load.state.presets.length,
        })}
      </p>
      <fieldset>
        <legend>{t('history.load.choice')}</legend>
        <label class="check">
          <input
            type="radio"
            name="sf-choice"
            data-testid="sf-choice-accept"
            value="accept"
            bind:group={choice}
          />
          <span>{t('history.load.accept')}</span>
        </label>
        <p class="hint">{t('history.load.acceptHint')}</p>
        <label class="check">
          <input
            type="radio"
            name="sf-choice"
            data-testid="sf-choice-keep"
            value="keep"
            bind:group={choice}
          />
          <span>{t('history.load.keep')}</span>
        </label>
        <p class="hint">{t('history.load.keepHint')}</p>
        {#if choice === 'keep'}
          <label class="field">
            <span>{t('history.load.name')}</span>
            <input data-testid="sf-name" type="text" bind:value={name} />
          </label>
          <label class="field">
            <span>{t('history.load.comment')}</span>
            <input data-testid="sf-comment" type="text" bind:value={comment} />
          </label>
        {/if}
      </fieldset>
      <button
        type="button"
        data-testid="sf-apply"
        disabled={busy || (choice === 'keep' && name.trim() === '')}
        onclick={() => void apply()}
      >
        {choice === 'keep' ? t('history.load.keepConfirm') : t('history.load.acceptConfirm')}
      </button>
    {/if}

    {#if done}
      <p role="status" data-testid="sf-done">{t(`history.done.${done}`)}</p>
    {/if}
  </section>

  {#if undoable}
    <section aria-labelledby="sf-undo-title">
      <h3 id="sf-undo-title">{t('history.undo.title')}</h3>
      <p class="hint">
        {t('history.undo.hint', { date: new Date(undoable.createdAt).toLocaleString() })}
      </p>
      <button type="button" data-testid="sf-undo" disabled={busy} onclick={() => void undo()}>
        {t('history.undo.button')}
      </button>
    </section>
  {/if}

  {#if error}
    <p class="error" role="alert" data-testid="sf-error">{error}</p>
  {/if}
  <div class="row">
    <button type="button" data-testid="sf-history" onclick={onHistory}>
      {t('history.manager.open')}
    </button>
    <button type="button" data-testid="sf-close" onclick={onClose}>{t('history.close')}</button>
  </div>
</DialogFrame>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }
  h3 {
    margin: 0;
    font-size: 1rem;
  }
  fieldset {
    margin: 0;
    padding: 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    width: 100%;
    box-sizing: border-box;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    width: 100%;
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    min-height: 2rem;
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

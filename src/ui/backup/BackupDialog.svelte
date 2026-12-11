<script lang="ts">
  import {
    BACKUP_PARTS,
    BackupError,
    backupFileName,
    createBackup,
    readBackup,
    restoreBackup,
    type Backup,
    type BackupPart,
    type RestoreResult,
  } from '../../core/backup';
  import type { Translate } from '../../core/i18n';
  import { ACTIONS } from '../settings/actions';
  import MessageAction from '../settings/MessageAction.svelte';
  import type { StorageApi } from '../../core/storage';

  interface Props {
    storage: StorageApi;
    t: Translate;
    onClose: () => void;
    /** Called when the user chooses to reload after a restore (default: reload the page). */
    onReload?: (() => void) | undefined;
    /** Hands the backup file to the user (default: browser download). */
    saveFile?: ((file: Blob, name: string) => void) | undefined;
    /** Opens with the focus on the restore part (the "Restore a backup" entry, SPEC §13 D29). */
    focusRestore?: boolean | undefined;
  }
  let { storage, t, onClose, onReload, saveFile, focusRestore }: Props = $props();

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

  let busy = $state(false);
  let saved = $state('');
  let error = $state('');
  let backup: Backup | undefined = $state.raw();
  let chosen: Record<BackupPart, boolean> = $state({
    takes: true,
    tracks: true,
    audio: true,
  });
  let restored = $state(false);
  let result: RestoreResult | undefined = $state.raw();

  const anyChosen = $derived(BACKUP_PARTS.some((p) => chosen[p]));
  const mb = (bytes: number) => (bytes / 1_048_576).toFixed(1);

  async function save() {
    busy = true;
    error = '';
    saved = '';
    try {
      const file = await createBackup(storage);
      const name = backupFileName();
      (saveFile ?? download)(file, name);
      saved = name;
    } catch {
      error = t('backup.error.create');
    } finally {
      busy = false;
    }
  }

  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    error = '';
    backup = undefined;
    try {
      backup = await readBackup(file);
    } catch (err) {
      error = t(`backup.error.${err instanceof BackupError ? err.code : 'format'}`);
    }
  }

  async function restore() {
    if (!backup) return;
    busy = true;
    error = '';
    try {
      result = await restoreBackup(
        storage,
        backup,
        BACKUP_PARTS.filter((p) => chosen[p]),
      );
      backup = undefined;
      restored = true;
    } catch {
      error = t('backup.error.save');
    } finally {
      busy = false;
    }
  }

  let dialog: HTMLElement | undefined = $state();
  let restoreInput: HTMLInputElement | undefined = $state();
  $effect(() => {
    if (focusRestore && restoreInput) restoreInput.focus();
    else dialog?.focus();
  });
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="backup-title"
    tabindex="-1"
    data-testid="backup-dialog"
    bind:this={dialog}
    onkeydown={(e) => e.key === 'Escape' && !restored && onClose()}
  >
    <h2 id="backup-title">{t('backup.title')}</h2>
    <p class="warning" role="note" data-testid="backup-warning">{t('backup.warning')}</p>
    <MessageAction {t} action={ACTIONS.settingsFile} testid="backup-warning-action" />

    {#if restored}
      <p role="status" data-testid="restore-done">{t('backup.restore.done')}</p>
      {#if result}
        <p class="hint" data-testid="restore-summary">
          {t('backup.restore.summary', {
            takes: result.added.takes,
            tracks: result.added.tracks,
            audio: result.added.audio,
            kept: result.skipped.takes + result.skipped.tracks + result.skipped.audio,
          })}
        </p>
      {/if}
      <button
        type="button"
        data-testid="restore-reload"
        onclick={() => (onReload ?? (() => window.location.reload()))()}
      >
        {t('backup.restore.reload')}
      </button>
    {:else}
      <section aria-labelledby="backup-save-title">
        <h3 id="backup-save-title">{t('backup.save.title')}</h3>
        <p class="hint">{t('backup.save.hint')}</p>
        <MessageAction {t} action={ACTIONS.settingsFile} testid="backup-save-hint-action" />
        <button type="button" data-testid="backup-save" disabled={busy} onclick={() => void save()}>
          {t('backup.save.button')}
        </button>
        {#if saved}
          <p class="hint" role="status" data-testid="backup-saved">
            {t('backup.save.done', { name: saved })}
          </p>
        {/if}
      </section>

      <section aria-labelledby="backup-restore-title">
        <h3 id="backup-restore-title">{t('backup.restore.title')}</h3>
        <p class="hint">{t('backup.restore.hint')}</p>
        <label class="field">
          <span>{t('backup.restore.file')}</span>
          <input
            data-testid="restore-file"
            bind:this={restoreInput}
            type="file"
            accept=".mustrain-backup,application/octet-stream"
            onchange={(e) => void onFile(e)}
          />
        </label>
        {#if backup}
          {@const info = backup.info}
          <p class="hint" data-testid="restore-info">
            {t('backup.restore.made', { date: new Date(info.createdAt).toLocaleString() })}
          </p>
          <fieldset>
            <legend>{t('backup.restore.parts')}</legend>
            {#each BACKUP_PARTS as part (part)}
              <label class="check">
                <input
                  type="checkbox"
                  data-testid={`restore-part-${part}`}
                  bind:checked={chosen[part]}
                />
                <span>
                  {t(`backup.part.${part}`)}
                  ({part === 'audio'
                    ? t('backup.restore.audioCount', {
                        count: info.counts.audio,
                        size: mb(info.audioBytes),
                      })
                    : info.counts[part]})
                </span>
              </label>
            {/each}
          </fieldset>
          <p class="warning" data-testid="restore-replace">{t('backup.restore.replace')}</p>
          <button
            type="button"
            data-testid="restore-confirm"
            disabled={busy || !anyChosen}
            onclick={() => void restore()}
          >
            {t('backup.restore.confirm')}
          </button>
        {/if}
      </section>

      {#if error}
        <p class="error" role="alert" data-testid="backup-error">{error}</p>
      {/if}
      <button type="button" data-testid="backup-close" onclick={onClose}>
        {t('backup.close')}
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
    margin: 0;
    font-size: 1rem;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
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
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
    cursor: pointer;
    align-self: flex-start;
    max-width: 100%;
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
</style>

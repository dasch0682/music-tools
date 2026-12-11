<script lang="ts">
  import type { Translate } from '../../core/i18n';

  interface Props {
    t: Translate;
    /** Data group (SPEC §13 D8, D29): both open the data backup dialog. No entry when omitted. */
    onBackup?: (() => void) | undefined;
    onRestore?: (() => void) | undefined;
    /** Settings group: the settings file dialog and the history manager. */
    onSettingsFile?: (() => void) | undefined;
    onHistory?: (() => void) | undefined;
  }
  let { t, onBackup, onRestore, onSettingsFile, onHistory }: Props = $props();

  const data = $derived(
    [
      { id: 'backup', testid: 'open-backup', label: t('storage.entries.backup'), run: onBackup },
      {
        id: 'restore',
        testid: 'open-restore',
        label: t('storage.entries.restore'),
        run: onRestore,
      },
    ].filter((e) => e.run !== undefined),
  );
  const settings = $derived(
    [
      {
        id: 'settingsFile',
        testid: 'open-settings-file',
        label: t('storage.entries.settingsFile'),
        run: onSettingsFile,
      },
      {
        id: 'history',
        testid: 'open-history',
        label: t('storage.entries.history'),
        run: onHistory,
      },
    ].filter((e) => e.run !== undefined),
  );
</script>

{#if data.length > 0}
  <section aria-labelledby="storage-group-data" data-testid="group-data">
    <h3 id="storage-group-data">{t('storage.group.data')}</h3>
    <ul>
      {#each data as e (e.testid)}
        <li>
          <button
            type="button"
            class="entry"
            data-testid={e.testid}
            data-entry={e.id}
            onclick={e.run}
          >
            <span>{e.label}</span><span aria-hidden="true">›</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
{#if settings.length > 0}
  <section aria-labelledby="storage-group-settings" data-testid="group-settings">
    <h3 id="storage-group-settings">{t('storage.group.settings')}</h3>
    <ul>
      {#each settings as e (e.testid)}
        <li>
          <button
            type="button"
            class="entry"
            data-testid={e.testid}
            data-entry={e.id}
            onclick={e.run}
          >
            <span>{e.label}</span><span aria-hidden="true">›</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>
{/if}
{#if data.length > 0 || settings.length > 0}
  <p class="footer" data-testid="storage-two-files">{t('storage.entries.footer')}</p>
{/if}

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  h3 {
    margin: 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .entry {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    width: 100%;
    min-height: 44px;
    font: inherit;
    color: inherit;
    text-align: left;
    overflow-wrap: anywhere;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.35rem 0.75rem;
    cursor: pointer;
  }
  .entry:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .footer {
    margin: 0;
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
</style>

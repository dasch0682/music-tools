<script lang="ts">
  import type { Translate } from '../../core/i18n';

  interface Props {
    t: Translate;
    /** The settings file dialog and the history manager (SPEC §13 D29). No entry when omitted. */
    onSettingsFile?: (() => void) | undefined;
    onHistory?: (() => void) | undefined;
  }
  let { t, onSettingsFile, onHistory }: Props = $props();

  const entries = $derived(
    [
      {
        id: 'settingsFile',
        testid: 'open-settings-file',
        label: t('settings.storage.settingsFile'),
        run: onSettingsFile,
      },
      {
        id: 'history',
        testid: 'open-history',
        label: t('settings.storage.history'),
        run: onHistory,
      },
    ].filter((e) => e.run !== undefined),
  );
</script>

{#if entries.length > 0}
  <ul data-testid="group-settings">
    {#each entries as e (e.testid)}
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
{/if}

<style>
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
</style>

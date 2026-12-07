<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import { useCleanup } from './context';

  interface Props {
    t: Translate;
    /** Opens the cleanup helper; defaults to the one the shell provides. */
    onCleanup?: (() => void) | undefined;
  }
  let { t, onCleanup }: Props = $props();
  // svelte-ignore state_referenced_locally
  const open = onCleanup ?? useCleanup();
</script>

<!--
  Shown by a tool when the data space limit refuses a recording or an import (`DataError`
  `space-limit`, SPEC §13 D12): says why, offers the cleanup helper, never deletes anything itself.
-->
<div class="blocked" role="alert" data-testid="space-blocked">
  <p>{t('cleanup.blocked.message')}</p>
  {#if open}
    <button type="button" data-testid="space-blocked-open" onclick={open}
      >{t('cleanup.open')}</button
    >
  {/if}
</div>

<style>
  .blocked {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.75rem;
    background: var(--shell-surface);
    color: var(--shell-text);
  }
  p {
    margin: 0;
    font-weight: 600;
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
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
</style>

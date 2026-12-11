<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import { ACTIONS } from '../settings/actions';
  import MessageAction from '../settings/MessageAction.svelte';

  interface Props {
    t: Translate;
    /** Opens the cleanup helper; defaults to the one the shell provides. */
    onCleanup?: (() => void) | undefined;
  }
  let { t, onCleanup }: Props = $props();
</script>

<!--
  Shown by a tool when the data space limit refuses a recording or an import (`DataError`
  `space-limit`, SPEC §13 D12): says why, offers the cleanup helper, never deletes anything itself.
-->
<div class="blocked" role="alert" data-testid="space-blocked">
  <p>{t('cleanup.blocked.message')}</p>
  <MessageAction {t} action={ACTIONS.cleanup} {onCleanup} testid="space-blocked-open" />
  <MessageAction {t} action={ACTIONS.dataLimit} testid="space-blocked-limit" />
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
</style>

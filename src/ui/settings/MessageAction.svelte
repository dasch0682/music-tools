<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import { useCleanup } from '../cleanup/context';
  import type { MessageActionDef } from './actions';
  import { rememberActionOrigin } from './origin-focus';
  import { settingsHref } from './route';

  interface Props {
    action: MessageActionDef;
    t: Translate;
    /** Opens the cleanup helper (actions that lead there); defaults to the shell's. */
    onCleanup?: (() => void) | undefined;
    testid?: string | undefined;
  }
  let { action, t, onCleanup, testid }: Props = $props();
  // svelte-ignore state_referenced_locally
  const cleanup = onCleanup ?? useCleanup();
  const to = $derived(action.to);
  const href = $derived(to === 'cleanup' ? undefined : settingsHref(to.drawer, to.id));

  function go(e: MouseEvent) {
    const el = e.currentTarget as HTMLElement;
    rememberActionOrigin(el);
    if (to === 'cleanup') {
      cleanup?.();
      return;
    }
    // Same hash again (e.g. from a dialog over the settings): no hashchange, so send one.
    e.preventDefault();
    const hash = settingsHref(to.drawer, to.id);
    if (window.location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else window.location.hash = hash;
  }
</script>

<!--
  The action of a message that points at the settings or at the cleanup helper (T44): a link to
  the settings route, or a button for the helper. At least 44 px high; its accessible name names the
  target. Nothing renders when the helper is wanted but there is no storage.
-->
{#if to === 'cleanup'}
  {#if cleanup}
    <button
      type="button"
      class="action"
      data-testid={testid ?? 'message-action'}
      data-message-action={action.id}
      aria-label={t(action.nameKey)}
      onclick={go}>{t(action.labelKey)}<span aria-hidden="true">&nbsp;›</span></button
    >
  {/if}
{:else}
  <a
    class="action"
    {href}
    data-testid={testid ?? 'message-action'}
    data-message-action={action.id}
    aria-label={t(action.nameKey)}
    onclick={go}>{t(action.labelKey)}<span aria-hidden="true">&nbsp;›</span></a
  >
{/if}

<style>
  .action {
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
    min-width: 44px;
    min-height: 44px;
    padding: 0 0.75rem;
    font: inherit;
    color: var(--shell-accent);
    text-decoration: underline;
    background: transparent;
    border: 0;
    cursor: pointer;
  }
  .action:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
</style>

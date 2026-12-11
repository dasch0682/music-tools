<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import type { MessageActionDef } from './actions';
  import { rememberActionOrigin } from './origin-focus';
  import { settingsHref } from './route';

  interface Props {
    action: MessageActionDef;
    t: Translate;
    testid?: string | undefined;
  }
  let { action, t, testid }: Props = $props();
  const href = $derived(settingsHref(action.to.drawer, action.to.id));

  function go(e: MouseEvent) {
    rememberActionOrigin(e.currentTarget as HTMLElement);
    // Same hash again (e.g. from a dialog over the settings): no hashchange, so send one.
    e.preventDefault();
    const hash = settingsHref(action.to.drawer, action.to.id);
    if (window.location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
    else window.location.hash = hash;
  }
</script>

<!--
  The action of a message that points at the settings (T44): a link to the settings route. At
  least 44 px high; its accessible name names the target.
-->
<a
  class="action"
  {href}
  data-testid={testid ?? 'message-action'}
  data-message-action={action.id}
  aria-label={t(action.nameKey)}
  onclick={go}>{t(action.labelKey)}<span aria-hidden="true">&nbsp;›</span></a
>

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

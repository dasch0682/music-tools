<script lang="ts">
  import { onMount } from 'svelte';

  interface Props {
    message: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void;
    onCancel: () => void;
  }
  let { message, confirmLabel, cancelLabel, onConfirm, onCancel }: Props = $props();

  let dialog: HTMLElement | undefined = $state();
  onMount(() => dialog?.querySelector<HTMLElement>('[data-testid="confirm-cancel"]')?.focus());

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      // Only the confirmation closes, not the settings screen under it.
      e.stopPropagation();
      onCancel();
    } else if (e.key === 'Tab' && dialog) {
      const buttons = [...dialog.querySelectorAll<HTMLElement>('button')];
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  }
</script>

<div class="overlay">
  <div
    class="confirm"
    role="alertdialog"
    aria-modal="true"
    aria-describedby="settings-confirm-message"
    tabindex="-1"
    data-testid="settings-confirm"
    bind:this={dialog}
    onkeydown={onKey}
  >
    <p id="settings-confirm-message">{message}</p>
    <div class="actions">
      <button type="button" data-testid="confirm-cancel" onclick={onCancel}>{cancelLabel}</button>
      <button type="button" data-testid="confirm-ok" onclick={onConfirm}>{confirmLabel}</button>
    </div>
  </div>
</div>

<style>
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1rem;
    background: color-mix(in srgb, var(--shell-text) 45%, transparent);
  }
  .confirm {
    width: 100%;
    max-width: 24rem;
    box-sizing: border-box;
    padding: 1rem;
    background: var(--shell-surface);
    color: var(--shell-text);
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
  }
  p {
    margin: 0 0 1rem;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  button {
    min-height: 44px;
    min-width: 44px;
    font: inherit;
    color: inherit;
    background: var(--shell-surface);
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

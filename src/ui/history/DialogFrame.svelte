<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    /** Heading of the dialog. */
    title: string;
    testid: string;
    onEscape?: (() => void) | undefined;
    children: Snippet;
  }
  let { title, testid, onEscape, children }: Props = $props();
  const titleId = $derived(`${testid}-title`);
  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    tabindex="-1"
    data-testid={testid}
    bind:this={dialog}
    onkeydown={(e) => e.key === 'Escape' && onEscape?.()}
  >
    <h2 id={titleId}>{title}</h2>
    {@render children()}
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
    max-width: 36rem;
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
</style>

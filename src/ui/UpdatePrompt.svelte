<script lang="ts">
  interface Props {
    message: string;
    updateLabel: string;
    laterLabel: string;
    onUpdate: () => void;
    onLater: () => void;
  }
  let { message, updateLabel, laterLabel, onUpdate, onLater }: Props = $props();
</script>

<div class="update" role="status" data-testid="update-prompt">
  <span>{message}</span>
  <button type="button" data-testid="update-now" onclick={onUpdate}>{updateLabel}</button>
  <button type="button" data-testid="update-later" onclick={onLater}>{laterLabel}</button>
</div>

<style>
  .update {
    position: fixed;
    inset: auto 1rem 1rem 1rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    background: var(--shell-surface);
    color: var(--shell-text);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    z-index: 10;
  }
  .update span {
    flex: 1 1 12rem;
  }
  button {
    font: inherit;
    padding: 0.4rem 0.8rem;
    color: var(--shell-text);
    background: var(--shell-bg);
    border: 1px solid var(--shell-accent);
    border-radius: 0.375rem;
  }
</style>

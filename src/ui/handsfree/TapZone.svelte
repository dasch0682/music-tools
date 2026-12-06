<script lang="ts">
  interface Props {
    label: string;
    onTap: () => void;
  }
  let { label, onTap }: Props = $props();
</script>

<!-- Big tap zone (SPEC §8): one large target that triggers the tool's `toggle` action. -->
<button type="button" class="zone" data-testid="tap-zone" onclick={onTap}>{label}</button>

<style>
  .zone {
    display: block;
    width: 100%;
    min-height: 30vh;
    font: inherit;
    font-size: 1.25rem;
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 2px dashed var(--shell-border);
    border-radius: 0.75rem;
    cursor: pointer;
  }
  .zone:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
</style>

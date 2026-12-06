<script lang="ts">
  import type { ToolDefinition } from '../../core/tools';
  import type { Translate } from '../../core/i18n';

  interface Props {
    tools: readonly ToolDefinition[];
    activeId: string | undefined;
    t: Translate;
    onSelect: (id: string) => void;
  }
  let { tools, activeId, t, onSelect }: Props = $props();

  let bar: HTMLElement | undefined = $state();

  // Keep the active tab in view when the bar overflows.
  $effect(() => {
    if (!bar || !activeId) return;
    const el = [...bar.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (b) => b.dataset.toolId === activeId,
    );
    el?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' });
  });
</script>

<nav class="tabbar" aria-label={t('shell.tabs.label')}>
  <div class="scroller" role="tablist" bind:this={bar} data-testid="tabbar">
    {#each tools as tool (tool.id)}
      {@const Icon = tool.icon}
      <button
        type="button"
        role="tab"
        class="tab"
        data-tool-id={tool.id}
        aria-selected={tool.id === activeId}
        onclick={() => onSelect(tool.id)}
      >
        <span class="icon" aria-hidden="true"><Icon /></span>
        <span class="label">{t(tool.nameKey)}</span>
      </button>
    {/each}
  </div>
</nav>

<style>
  .tabbar {
    border-top: 1px solid var(--shell-border);
    background: var(--shell-surface);
    padding-bottom: env(safe-area-inset-bottom);
  }
  .scroller {
    display: flex;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    -webkit-overflow-scrolling: touch;
  }
  .tab {
    flex: 0 0 auto;
    min-width: 5.5rem;
    min-height: 3.5rem;
    scroll-snap-align: start;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.15rem;
    padding: 0.4rem 0.9rem;
    border: 0;
    background: none;
    color: var(--shell-muted);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
    border-top: 3px solid transparent;
  }
  .tab[aria-selected='true'] {
    color: var(--shell-accent);
    border-top-color: var(--shell-accent);
    font-weight: 600;
  }
  .tab:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: -2px;
  }
  .icon {
    display: inline-flex;
    width: 1.5rem;
    height: 1.5rem;
  }
  @media (min-width: 900px) {
    .tab {
      flex-direction: row;
      gap: 0.5rem;
      font-size: 0.95rem;
    }
  }
</style>

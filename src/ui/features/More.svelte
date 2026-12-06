<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ToolFeatures } from '../../core/tools';
  import type { Translate } from '../../core/i18n';

  interface Props {
    features: ToolFeatures;
    t: Translate;
    /** Put the advanced features here (wrap each in `Feature`). */
    children: Snippet;
  }
  let { features, t, children }: Props = $props();

  let version = $state(0);
  $effect(() => features.subscribe(() => version++));
  // No "More" when every advanced feature is hidden.
  const any = $derived.by(() => {
    void version;
    return features.visibleAdvanced().length > 0;
  });
</script>

{#if any}
  <details class="more" data-testid="more">
    <summary>{t('features.more')}</summary>
    <div class="body">{@render children()}</div>
  </details>
{/if}

<style>
  .more {
    margin-top: 1rem;
  }
  summary {
    cursor: pointer;
    min-height: 2.75rem;
    display: flex;
    align-items: center;
    color: var(--shell-muted);
  }
  .body {
    padding-top: 0.5rem;
  }
</style>

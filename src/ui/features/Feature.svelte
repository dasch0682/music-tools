<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ToolFeatures } from '../../core/tools';

  interface Props {
    features: ToolFeatures;
    /** Feature id from the tool's `features`. */
    id: string;
    children: Snippet;
  }
  let { features, id, children }: Props = $props();

  let version = $state(0);
  $effect(() => features.subscribe(() => version++));
  const shown = $derived.by(() => {
    void version;
    return features.isVisible(id);
  });
</script>

{#if shown}
  {@render children()}
{/if}

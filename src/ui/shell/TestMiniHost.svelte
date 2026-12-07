<script lang="ts">
  // Test probe (T21): a tool tab that embeds the Drone's mini strip. Not used by the app.
  import type { ToolProps } from '../../core/tools';
  let { ctx }: ToolProps = $props();
  // svelte-ignore state_referenced_locally
  const strip = ctx.mini?.('drone');
  // svelte-ignore state_referenced_locally
  const own = ctx.mini?.(ctx.toolId);
  // svelte-ignore state_referenced_locally
  const missing = ctx.mini?.('nope');
</script>

{#if strip}
  {@const Mini = strip.component}
  <Mini ctx={strip.ctx} hostPlaying={false} />
{/if}
<span data-testid="mini-own">{own ? 'yes' : 'no'}</span>
<span data-testid="mini-missing">{missing ? 'yes' : 'no'}</span>

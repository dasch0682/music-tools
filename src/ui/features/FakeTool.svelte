<script lang="ts">
  import type { ToolProps } from '../../core/tools';
  import { allTables, createTranslate } from '../../core/i18n';
  import Feature from './Feature.svelte';
  import More from './More.svelte';

  // Test-only tool: one basic feature, two advanced ones under More.
  let { ctx }: Partial<ToolProps> = $props();
  const t = createTranslate(() => 'en', allTables);
</script>

{#if ctx}
  <Feature features={ctx.features} id="note"><p data-testid="f-note">note</p></Feature>
  <More features={ctx.features} {t}>
    <Feature features={ctx.features} id="cents"><p data-testid="f-cents">cents</p></Feature>
    <Feature features={ctx.features} id="needle"><p data-testid="f-needle">needle</p></Feature>
  </More>
{/if}

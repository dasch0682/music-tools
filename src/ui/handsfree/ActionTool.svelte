<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';

  // Test-only tool: shows the last hands-free action it received.
  let { ctx }: Partial<ToolProps> = $props();
  let last = $state('');
  onMount(() => ctx?.onAction((id) => (last = id)));
</script>

<span data-testid="last-action">{last}</span>

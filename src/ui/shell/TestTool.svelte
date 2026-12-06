<script lang="ts">
  import type { ToolProps } from '../../core/tools';
  let { ctx }: Partial<ToolProps> = $props();
</script>

<span>{ctx?.toolId ?? ''}</span>
<span data-testid="mode">{ctx?.mode ?? ''}</span>
<button type="button" data-testid="pick-mode-b" onclick={() => ctx?.setMode('b')}>b</button>

<script lang="ts">
  import type { ToolProps } from '../../core/tools';
  let { ctx }: Partial<ToolProps> = $props();
</script>

<span>{ctx?.toolId ?? ''}</span>

<script lang="ts">
  // Test probe (T23): sends and receives tool hand-offs, shows whether it got storage. Not used
  // by the app.
  import { onMount } from 'svelte';
  import type { ToolHandoff, ToolProps } from '../../core/tools';
  let { ctx }: ToolProps = $props();
  let received: ToolHandoff[] = $state([]);
  let sent = $state('');
  onMount(() => ctx.onHandoff?.((h) => (received = [...received, h])));
</script>

<span data-testid="handoff-tool">{ctx.toolId}</span>
<span data-testid="handoff-storage">{ctx.storage ? 'yes' : 'no'}</span>
<span data-testid="handoff-can"
  >{['looper', ctx.toolId, 'nope'].map((id) => (ctx.canOpen?.(id) ? 'y' : 'n')).join('')}</span
>
<span data-testid="handoff-received"
  >{received.map((h) => `${h.id}:${h.name ?? ''}`).join(',')}</span
>
<span data-testid="handoff-sent">{sent}</span>
<button
  type="button"
  data-testid="handoff-send"
  onclick={() =>
    (sent = String(ctx.openIn?.('looper', { kind: 'data', id: 'c1-9-abc', name: 'Take 1' })))}
  >send</button
>
<button
  type="button"
  data-testid="handoff-send-missing"
  onclick={() => (sent = String(ctx.openIn?.('nope', { kind: 'data', id: 'x' })))}>missing</button
>

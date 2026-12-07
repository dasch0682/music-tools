<script lang="ts">
  // Test probe for mini strips (T21): shows what the host gave it. Not used by the app.
  import type { MiniProps } from './types';
  let { ctx, hostPlaying }: MiniProps = $props();
</script>

<span
  data-testid="test-mini"
  data-tool={ctx.toolId}
  data-host={ctx.hostId}
  data-scope={JSON.stringify(ctx.scope)}
  data-host-playing={String(hostPlaying)}
></span>

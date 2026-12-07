<script lang="ts">
  // Test-only host (T24): provides the shell's cleanup-helper opener, then shows the Looper.
  // Not imported by the app.
  import type { ComponentProps } from 'svelte';
  import { provideCleanup } from '../../ui/cleanup';
  import Looper from './Looper.svelte';

  type Props = ComponentProps<typeof Looper> & { onCleanup: () => void };
  let { onCleanup, ...rest }: Props = $props();
  // svelte-ignore state_referenced_locally
  provideCleanup(onCleanup);
</script>

<Looper {...rest} />

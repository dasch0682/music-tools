<script lang="ts">
  // Test-only host (T23): provides the shell's cleanup-helper opener, then shows the Recorder.
  // Not imported by the app.
  import type { ComponentProps } from 'svelte';
  import { provideCleanup } from '../../ui/cleanup';
  import Recorder from './Recorder.svelte';

  type Props = ComponentProps<typeof Recorder> & { onCleanup: () => void };
  let { onCleanup, ...rest }: Props = $props();
  // svelte-ignore state_referenced_locally
  provideCleanup(onCleanup);
</script>

<Recorder {...rest} />

<script lang="ts">
  // Test-only stand-in for a recording tool whose save was refused by the space limit (T23 will
  // show `SpaceBlocked` the same way). Not imported by the app.
  import { allTables, createTranslate } from '../../core/i18n';
  import SpaceBlocked from './SpaceBlocked.svelte';
  const t = createTranslate(() => 'en', allTables);
</script>

<SpaceBlocked {t} />

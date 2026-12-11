<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import { ACTIONS } from '../settings/actions';
  import MessageAction from '../settings/MessageAction.svelte';
  import { barSegments, type DataSpace } from '../../core/storage';

  interface Props {
    space: DataSpace;
    t: Translate;
    /** Bar and legend only (the caller shows the limit and the room itself). */
    compact?: boolean;
  }
  let { space, t, compact = false }: Props = $props();

  const seg = $derived(barSegments(space));
  const mb = (bytes: number) => (bytes / 1_048_576).toFixed(1);
  const pct = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;
  const usedText = $derived(mb(space.usedBytes));
  const unusedText = $derived(mb(space.unusedBytes));
  const freeText = $derived(mb(space.limitRoomBytes));
  const summary = $derived(
    t('cleanup.bar.summary', {
      used: usedText,
      unused: unusedText,
      free: freeText,
      limit: mb(space.limits.maxDataBytes),
    }),
  );
</script>

<div class="storage-bar" data-testid="storage-bar">
  <div class="bar" role="img" aria-label={summary}>
    <span class="used" data-testid="bar-used" style:flex-basis={pct(seg.used)}></span>
    <span class="unused" data-testid="bar-unused" style:flex-basis={pct(seg.unused)}></span>
    <span class="free" data-testid="bar-free" style:flex-basis={pct(seg.free)}></span>
  </div>
  <!-- The legend carries the meaning in words: colour and pattern only help. -->
  <ul class="legend">
    <li>
      <span class="swatch used" aria-hidden="true"></span>
      <span data-testid="legend-used">{t('cleanup.bar.used', { size: usedText })}</span>
    </li>
    <li>
      <span class="swatch unused" aria-hidden="true"></span>
      <span data-testid="legend-unused">{t('cleanup.bar.unused', { size: unusedText })}</span>
    </li>
    <li>
      <span class="swatch free" aria-hidden="true"></span>
      <span data-testid="legend-free">{t('cleanup.bar.free', { size: freeText })}</span>
    </li>
  </ul>
  {#if !compact}
    <p class="limit" data-testid="bar-limit">
      {t('cleanup.bar.limit', { limit: mb(space.limits.maxDataBytes) })}
      <MessageAction {t} action={ACTIONS.dataLimit} testid="bar-limit-action" />
    </p>
    <p class="room" data-testid="bar-room">
      {t('cleanup.bar.room', { room: mb(space.roomLeftBytes) })}
    </p>
  {/if}
</div>

<style>
  .storage-bar {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  .bar {
    display: flex;
    height: 1rem;
    overflow: hidden;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    background: var(--shell-bg);
  }
  .bar > span {
    flex-grow: 0;
    flex-shrink: 0;
    min-width: 0;
  }
  .used,
  .swatch.used {
    background: var(--shell-accent);
  }
  .unused,
  .swatch.unused {
    background: repeating-linear-gradient(
      45deg,
      var(--shell-accent) 0 3px,
      var(--shell-bg) 3px 6px
    );
  }
  .free,
  .swatch.free {
    background: var(--shell-bg);
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
    font-size: 0.875rem;
  }
  .legend li {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .swatch {
    display: inline-block;
    width: 0.9rem;
    height: 0.9rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.2rem;
  }
  p {
    margin: 0;
  }
  .limit {
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

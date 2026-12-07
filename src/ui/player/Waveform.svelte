<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import {
    SEEK_STEP_SECONDS,
    clampTime,
    formatTime,
    ratioAtTime,
    timeAtRatio,
    type LoopRange,
    type Peak,
  } from '../../core/player';

  interface Props {
    t: Translate;
    peaks: readonly Peak[];
    duration: number;
    current: number;
    /** A–B loop to shade, if set. */
    loop: LoopRange | undefined;
    /** Whether the loop is on (shaded stronger). */
    looping: boolean;
    disabled?: boolean;
    onSeek: (time: number) => void;
  }
  let { t, peaks, duration, current, loop, looping, disabled = false, onSeek }: Props = $props();

  const columns = $derived(Math.max(1, peaks.length));
  const playedColumns = $derived(ratioAtTime(current, duration) * columns);
  const x = (time: number) => ratioAtTime(time, duration) * columns;

  let dragging = false;
  function seekAt(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    onSeek(timeAtRatio((e.clientX - rect.left) / rect.width, duration));
  }
  function down(e: PointerEvent) {
    if (disabled) return;
    dragging = true;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    seekAt(e);
  }
  function move(e: PointerEvent) {
    if (dragging && !disabled) seekAt(e);
  }
  function up() {
    dragging = false;
  }
  function key(e: KeyboardEvent) {
    if (disabled) return;
    const to =
      e.key === 'ArrowLeft' || e.key === 'ArrowDown'
        ? current - SEEK_STEP_SECONDS
        : e.key === 'ArrowRight' || e.key === 'ArrowUp'
          ? current + SEEK_STEP_SECONDS
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? duration
              : undefined;
    if (to === undefined) return;
    e.preventDefault();
    onSeek(clampTime(to, duration));
  }
</script>

<!--
  Waveform with seek (T22): click or drag to move the play position; arrow keys move by
  SEEK_STEP_SECONDS, Home/End to the ends. Played part, playhead and A–B loop are drawn with
  theme tokens and differ by shape/opacity, not only by colour.
-->
<div
  class="wave"
  class:disabled
  role="slider"
  tabindex={disabled ? -1 : 0}
  aria-label={t('player.position')}
  aria-valuemin={0}
  aria-valuemax={Math.round(duration)}
  aria-valuenow={Math.round(current)}
  aria-valuetext={t('player.time', {
    current: formatTime(current),
    total: formatTime(duration),
  })}
  aria-disabled={disabled}
  data-testid="player-waveform"
  onpointerdown={down}
  onpointermove={move}
  onpointerup={up}
  onpointercancel={up}
  onkeydown={key}
>
  <svg viewBox="0 0 {columns} 100" preserveAspectRatio="none" aria-hidden="true">
    {#if loop}
      <rect
        class="loop"
        class:on={looping}
        data-testid="player-loop-region"
        x={x(loop.a)}
        y="0"
        width={Math.max(0, x(loop.b) - x(loop.a))}
        height="100"
      />
    {/if}
    {#if peaks.length > 0}
      {#each peaks as p, i (i)}
        <rect
          class="bar"
          class:played={i < playedColumns}
          x={i + 0.1}
          y={50 - p.max * 48}
          width="0.8"
          height={Math.max(1, (p.max - p.min) * 48)}
        />
      {/each}
    {:else}
      <rect class="bar flat" x="0" y="49" width={columns} height="2" />
    {/if}
    {#if loop}
      <line class="mark" x1={x(loop.a)} x2={x(loop.a)} y1="0" y2="100" />
      <line class="mark" x1={x(loop.b)} x2={x(loop.b)} y1="0" y2="100" />
    {/if}
    <line
      class="head"
      data-testid="player-playhead"
      x1={playedColumns}
      x2={playedColumns}
      y1="0"
      y2="100"
    />
  </svg>
</div>

<style>
  .wave {
    position: relative;
    height: 5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    background: var(--shell-surface);
    cursor: pointer;
    touch-action: none;
    overflow: hidden;
  }
  .wave.disabled {
    cursor: default;
    opacity: 0.6;
  }
  .wave:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .bar {
    fill: var(--shell-muted);
    opacity: 0.55;
  }
  .bar.played {
    fill: var(--shell-accent);
    opacity: 1;
  }
  .loop {
    fill: var(--shell-accent);
    opacity: 0.08;
  }
  .loop.on {
    opacity: 0.2;
  }
  .mark {
    stroke: var(--shell-text);
    stroke-width: 1;
    stroke-dasharray: 4 3;
    vector-effect: non-scaling-stroke;
  }
  .head {
    stroke: var(--shell-text);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
  }
</style>

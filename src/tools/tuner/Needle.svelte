<script lang="ts">
  import { IN_TUNE_CENTS } from './reading';

  interface Props {
    /** Offset in cents (−50 … +50), or null when nothing is measured (needle at rest). */
    cents: number | null;
    /** Accessible description of the current value. */
    label: string;
  }
  let { cents, label }: Props = $props();

  // ±50 cents spans ±60° of the dial.
  const DEG_PER_CENT = 60 / 50;
  const CX = 100;
  const CY = 110;
  const R = 90;
  const point = (c: number, r: number) => {
    const a = ((c * DEG_PER_CENT - 90) * Math.PI) / 180;
    return { x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
  };
  const arc = (from: number, to: number, r: number) => {
    const a = point(from, r);
    const b = point(to, r);
    return `M ${a.x} ${a.y} A ${r} ${r} 0 0 1 ${b.x} ${b.y}`;
  };
  const ticks = [-50, -40, -30, -20, -10, 0, 10, 20, 30, 40, 50];
  const angle = $derived(cents === null ? 0 : Math.max(-50, Math.min(50, cents)) * DEG_PER_CENT);
  const inTune = $derived(cents !== null && Math.abs(cents) <= IN_TUNE_CENTS);
</script>

<svg
  class="needle"
  class:idle={cents === null}
  class:in-tune={inTune}
  viewBox="0 0 200 125"
  role="img"
  aria-label={label}
  data-testid="tuner-needle"
  data-angle={angle.toFixed(1)}
>
  <path class="scale" d={arc(-50, 50, R)} />
  <path class="zone" d={arc(-IN_TUNE_CENTS, IN_TUNE_CENTS, R)} />
  {#each ticks as tick (tick)}
    {@const a = point(tick, R)}
    {@const b = point(tick, tick % 50 === 0 || tick === 0 ? R - 14 : R - 8)}
    <line class="tick" class:major={tick === 0} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
  {/each}
  <text class="end" x={point(-50, R + 2).x - 4} y={point(-50, R + 2).y + 14}>−50</text>
  <text class="end" x={point(50, R + 2).x + 4} y={point(50, R + 2).y + 14} text-anchor="end">+50</text>
  <g transform={`rotate(${angle} ${CX} ${CY})`}>
    <line class="hand" x1={CX} y1={CY} x2={CX} y2={CY - R + 6} />
  </g>
  <circle class="hub" cx={CX} cy={CY} r="5" />
</svg>

<style>
  .needle {
    display: block;
    width: 100%;
    /* Shrinks on short screens so the listen button stays in view (SPEC §13 D22). */
    max-width: min(22rem, max(14rem, 34dvh));
    margin: 0 auto;
    color: var(--shell-text);
  }
  .scale {
    fill: none;
    stroke: var(--shell-border);
    stroke-width: 3;
  }
  .zone {
    fill: none;
    stroke: var(--shell-accent);
    stroke-width: 7;
    stroke-linecap: round;
  }
  .tick {
    stroke: var(--shell-muted);
    stroke-width: 1.5;
  }
  .tick.major {
    stroke: var(--shell-text);
    stroke-width: 3;
  }
  .end {
    fill: var(--shell-muted);
    font-size: 10px;
  }
  .hand {
    stroke: var(--shell-text);
    stroke-width: 3;
    stroke-linecap: round;
    transition: transform 80ms linear;
  }
  .in-tune .hand {
    stroke: var(--shell-accent);
    stroke-width: 5;
  }
  .hub {
    fill: var(--shell-text);
  }
  .idle .hand,
  .idle .hub {
    opacity: 0.3;
  }
</style>

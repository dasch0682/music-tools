<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';
  import type { SettingDef, SettingValue } from '../../core/settings';
  import { Feature, More } from '../../ui/features';
  import type { Click } from './clock';
  import { MAX_BEATS, MIN_BEATS, accentsFor, nextAccent, type Accent } from './meter';
  import { createMetronome, type MetronomeStart } from './player';
  import {
    accentsSetting,
    beatsSetting,
    countInSetting,
    tempoSetting,
    unitSetting,
  } from './settings';
  import { MAX_TEMPO, MIN_TEMPO, clampTempo, createTapTempo } from './tempo';

  let { ctx }: ToolProps = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, features, toolId } = ctx;

  // Values from the settings cascade (SPEC §5), for this tab's scope.
  let tempo = $state(tempoSetting.default);
  let beats = $state(beatsSetting.default);
  let unit = $state(unitSetting.default);
  let stored = $state<readonly Accent[]>(accentsSetting.default);
  let countIn = $state(countInSetting.default);
  $effect(() => {
    if (!settings) return;
    const offs = [
      settings.subscribe(tempoSetting, scope, (v) => (tempo = v)),
      settings.subscribe(beatsSetting, scope, (v) => (beats = v)),
      settings.subscribe(unitSetting, scope, (v) => (unit = v)),
      settings.subscribe(accentsSetting, scope, (v) => (stored = v)),
      settings.subscribe(countInSetting, scope, (v) => (countIn = v)),
    ];
    return () => offs.forEach((off) => off());
  });

  const accents = $derived(accentsFor(stored, beats));

  type Status = 'idle' | 'countIn' | 'playing' | Exclude<MetronomeStart, 'ok'>;
  let status = $state<Status>('idle');
  const metronome = audio
    ? createMetronome(audio, (click: Click) => {
        if (status === 'countIn' || status === 'playing')
          status = click.countIn ? 'countIn' : 'playing';
      })
    : undefined;

  // Changes reach a running metronome at the next beat.
  $effect(() => metronome?.setTempo(tempo));
  $effect(() => metronome?.setMeter(beats, accents));

  function stop() {
    metronome?.stop();
    status = 'idle';
  }

  async function start() {
    if (!metronome) {
      status = 'unavailable';
      return;
    }
    status = countIn > 0 ? 'countIn' : 'playing';
    const result = await metronome.start({ tempo, beats, accents, countInBars: countIn });
    if (result !== 'ok') status = result;
  }

  const running = $derived(status === 'countIn' || status === 'playing');
  function toggle() {
    if (running) stop();
    else void start();
  }

  function save<T extends SettingValue>(def: SettingDef<T>, value: T) {
    if (settings) void settings.set(def, 'tool', value, scope);
  }

  function setTempo(value: number) {
    if (!Number.isFinite(value)) return;
    tempo = clampTempo(value);
    save(tempoSetting, tempo);
  }
  function setBeats(value: number) {
    if (!Number.isFinite(value)) return;
    beats = Math.min(MAX_BEATS, Math.max(MIN_BEATS, Math.round(value)));
    save(beatsSetting, beats);
  }
  function setUnit(value: number) {
    unit = value;
    save(unitSetting, value);
  }
  function setCountIn(value: number) {
    countIn = value;
    save(countInSetting, value);
  }
  function cycleAccent(i: number) {
    const next = accents.slice();
    next[i] = nextAccent(next[i] ?? 'normal');
    stored = next;
    save(accentsSetting, next);
  }

  const tapper = createTapTempo();
  function tap() {
    const bpm = tapper.tap(performance.now());
    if (bpm !== null) setTempo(bpm);
  }

  onMount(() => {
    const offAction = ctx.onAction((id) => {
      if (id === 'toggle') toggle();
      else if (id === 'tempoUp') setTempo(tempo + 1);
      else if (id === 'tempoDown') setTempo(tempo - 1);
      else if (id === 'tap') tap();
    });
    // Leaving the tab (or stopping all sound) silences the metronome.
    const offStop = audio?.onStop(toolId, stop);
    return () => {
      offAction();
      offStop?.();
      stop();
    };
  });

  const message = $derived(
    status === 'idle'
      ? t('metronome.status.idle')
      : status === 'countIn'
        ? t('metronome.status.countIn')
        : status === 'playing'
          ? t('metronome.status.playing')
          : t(`metronome.error.${status}`),
  );
</script>

<section class="metronome" data-testid="metronome">
  <p class="status" data-testid="metronome-status" aria-live="polite">{message}</p>

  <Feature {features} id="tempo">
    <div class="tempo">
      <button
        type="button"
        class="step"
        data-testid="metronome-tempo-down"
        aria-label={t('metronome.action.tempoDown')}
        onclick={() => setTempo(tempo - 1)}>−</button
      >
      <label class="detail">
        <span>{t('metronome.tempo.label')}</span>
        <input
          type="number"
          class="bpm"
          min={MIN_TEMPO}
          max={MAX_TEMPO}
          step="1"
          value={tempo}
          data-testid="metronome-tempo"
          onchange={(e) => setTempo(Number(e.currentTarget.value))}
        />
      </label>
      <button
        type="button"
        class="step"
        data-testid="metronome-tempo-up"
        aria-label={t('metronome.action.tempoUp')}
        onclick={() => setTempo(tempo + 1)}>+</button
      >
    </div>
    <input
      type="range"
      class="slider"
      min={MIN_TEMPO}
      max={MAX_TEMPO}
      step="1"
      value={tempo}
      aria-label={t('metronome.tempo.label')}
      data-testid="metronome-tempo-slider"
      oninput={(e) => setTempo(Number(e.currentTarget.value))}
    />
  </Feature>

  <Feature {features} id="tap">
    <button type="button" class="tap" data-testid="metronome-tap" onclick={tap}>
      {t('metronome.tap.label')}
    </button>
  </Feature>

  <Feature {features} id="meter">
    <div class="meter" role="group" aria-label={t('metronome.meter.label')}>
      <label class="detail">
        <span>{t('metronome.meter.beats')}</span>
        <select
          value={beats}
          data-testid="metronome-beats"
          onchange={(e) => setBeats(Number(e.currentTarget.value))}
        >
          {#each Array.from({ length: MAX_BEATS - MIN_BEATS + 1 }, (_, i) => i + MIN_BEATS) as b (b)}
            <option value={b}>{b}</option>
          {/each}
        </select>
      </label>
      <span class="slash" aria-hidden="true">/</span>
      <label class="detail">
        <span>{t('metronome.meter.unit')}</span>
        <select
          value={unit}
          data-testid="metronome-unit"
          onchange={(e) => setUnit(Number(e.currentTarget.value))}
        >
          {#each unitSetting.options ?? [] as o (o.value)}
            <option value={o.value}>{o.value}</option>
          {/each}
        </select>
      </label>
    </div>
  </Feature>

  <Feature {features} id="accents">
    <ol class="beats" aria-label={t('metronome.accents.label')} data-testid="metronome-accents">
      {#each accents as accent, i (i)}
        <li>
          <button
            type="button"
            class="beat {accent}"
            data-testid="metronome-beat"
            data-accent={accent}
            aria-label={t('metronome.accents.beat', {
              beat: i + 1,
              accent: t(`metronome.accent.${accent}`),
            })}
            onclick={() => cycleAccent(i)}
          >
            <span class="num">{i + 1}</span>
            <span class="label">{t(`metronome.accent.${accent}`)}</span>
          </button>
        </li>
      {/each}
    </ol>
    <p class="hint">{t('metronome.accents.hint')}</p>
  </Feature>

  <button
    type="button"
    class="toggle"
    aria-pressed={running}
    data-testid="metronome-toggle"
    onclick={toggle}
  >
    {running ? t('metronome.action.stop') : t('metronome.action.start')}
  </button>

  <More {features} {t}>
    <Feature {features} id="countIn">
      <label class="detail">
        <span>{t('metronome.countIn.label')}</span>
        <select
          value={countIn}
          data-testid="metronome-count-in"
          onchange={(e) => setCountIn(Number(e.currentTarget.value))}
        >
          {#each Array.from({ length: (countInSetting.max ?? 4) + 1 }, (_, i) => i) as n (n)}
            <option value={n}>
              {n === 0 ? t('metronome.countIn.off') : t('metronome.countIn.bars', { count: n })}
            </option>
          {/each}
        </select>
      </label>
    </Feature>
  </More>
</section>

<style>
  .metronome {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
    max-width: 32rem;
    margin: 0 auto;
    text-align: center;
  }
  .status {
    margin: 0;
    min-height: 1.5em;
    color: var(--shell-muted);
  }
  .tempo,
  .meter {
    display: flex;
    justify-content: center;
    align-items: flex-end;
    gap: 0.75rem;
  }
  .slash {
    font-size: 1.5rem;
    padding-bottom: 0.25rem;
  }
  .bpm {
    width: 6rem;
    font: inherit;
    font-size: 2rem;
    text-align: center;
  }
  .slider {
    width: 100%;
    max-width: 20rem;
    align-self: center;
  }
  .step,
  .tap,
  .beat {
    min-height: 2.75rem;
    min-width: 2.75rem;
    font: inherit;
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    cursor: pointer;
  }
  .tap {
    align-self: center;
    min-width: 8rem;
  }
  .beats {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .beat {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0.25rem 0.5rem;
  }
  .beat .num {
    font-weight: 600;
  }
  .beat .label {
    font-size: 0.75rem;
  }
  /* Accents are told apart by text and border weight, not by colour alone. */
  .beat.loud {
    border: 3px solid var(--shell-accent);
    font-weight: 700;
  }
  .beat.soft,
  .beat.off {
    color: var(--shell-muted);
  }
  .beat.off {
    border-style: dashed;
  }
  .toggle {
    align-self: center;
    min-height: 2.75rem;
    min-width: 10rem;
    padding: 0.5rem 1.5rem;
    font: inherit;
    font-size: 1.125rem;
    color: var(--shell-bg);
    background: var(--shell-accent);
    border: none;
    border-radius: 999px;
    cursor: pointer;
  }
  .toggle[aria-pressed='true'] {
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 2px solid var(--shell-accent);
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    align-items: center;
    margin: 0.5rem 0;
  }
  .hint {
    margin: 0.25rem 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

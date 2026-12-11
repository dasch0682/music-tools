<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';
  import type { SettingDef, SettingValue } from '../../core/settings';
  import { AdvancedPanel } from '../../ui/advanced';
  import { Feature } from '../../ui/features';
  import type { Click } from './clock';
  import { MAX_BEATS, MIN_BEATS, accentsFor, nextAccent, type Accent } from './meter';
  import { SOUNDS, createMetronome, type ClickSound, type MetronomeStart } from './player';
  import {
    accentsSetting,
    beatsSetting,
    countInSetting,
    silentSetting,
    soundSetting,
    subdivisionSetting,
    swingSetting,
    tempoSetting,
    unitSetting,
    vibrateSetting,
  } from './settings';
  import { MAX_SWING, MIN_SWING, SUBDIVISIONS, swings, type Subdivision } from './subdivision';
  import { canVibrate, vibrate, vibrationFor } from './vibration';
  import { MAX_TEMPO, MIN_TEMPO, clampTempo, createTapTempo } from './tempo';

  let { ctx }: ToolProps = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, features, toolId, mini } = ctx;

  // Values from the settings cascade (SPEC §5), for this tab's scope.
  let tempo = $state(tempoSetting.default);
  let beats = $state(beatsSetting.default);
  let unit = $state(unitSetting.default);
  let stored = $state<readonly Accent[]>(accentsSetting.default);
  let countIn = $state(countInSetting.default);
  let subdivision = $state<Subdivision>(subdivisionSetting.default);
  let swing = $state(swingSetting.default);
  let sound = $state<ClickSound>(soundSetting.default);
  let silent = $state(silentSetting.default);
  let vibrateOn = $state(vibrateSetting.default);
  $effect(() => {
    if (!settings) return;
    const offs = [
      settings.subscribe(tempoSetting, scope, (v) => (tempo = v)),
      settings.subscribe(beatsSetting, scope, (v) => (beats = v)),
      settings.subscribe(unitSetting, scope, (v) => (unit = v)),
      settings.subscribe(accentsSetting, scope, (v) => (stored = v)),
      settings.subscribe(countInSetting, scope, (v) => (countIn = v)),
      settings.subscribe(subdivisionSetting, scope, (v) => (subdivision = v)),
      settings.subscribe(swingSetting, scope, (v) => (swing = v)),
      settings.subscribe(soundSetting, scope, (v) => (sound = v)),
      settings.subscribe(silentSetting, scope, (v) => (silent = v)),
      settings.subscribe(vibrateSetting, scope, (v) => (vibrateOn = v)),
    ];
    return () => offs.forEach((off) => off());
  });

  const accents = $derived(accentsFor(stored, beats));

  type Status = 'idle' | 'countIn' | 'playing' | Exclude<MetronomeStart, 'ok'>;
  let status = $state<Status>('idle');
  /** Mini drone strip (T21): the Drone's, through the shell; sounds along with Start. */
  const droneStrip = mini?.('drone');
  /** The click just heard (visual beat); `n` counts clicks so each one restarts the pulse. */
  let shown = $state<{ beat: number; sub: number; loud: boolean; n: number } | undefined>();
  const vibrationAvailable = canVibrate();
  const metronome = audio
    ? createMetronome(audio, (click: Click) => {
        if (status !== 'countIn' && status !== 'playing') return;
        status = click.countIn ? 'countIn' : 'playing';
        shown = {
          beat: click.beat,
          sub: click.sub,
          loud: click.accent === 'loud',
          n: (shown?.n ?? 0) + 1,
        };
        if (vibrateOn) vibrate(vibrationFor(click));
      })
    : undefined;

  // Changes reach a running metronome at the next beat (sound changes at the next click).
  $effect(() => metronome?.setTempo(tempo));
  $effect(() => metronome?.setMeter(beats, accents));
  $effect(() => metronome?.setSubdivision(subdivision, swing));
  $effect(() => metronome?.setSound(sound));
  $effect(() => metronome?.setSilent(silent));

  function stop() {
    metronome?.stop();
    status = 'idle';
    shown = undefined;
  }

  async function start() {
    if (!metronome) {
      status = 'unavailable';
      return;
    }
    status = countIn > 0 ? 'countIn' : 'playing';
    const result = await metronome.start({
      tempo,
      beats,
      accents,
      countInBars: countIn,
      subdivision,
      swing,
      sound,
      silent,
    });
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
  function setSubdivision(value: string) {
    const option = subdivisionSetting.options?.find((o) => o.value === value);
    if (!option) return;
    subdivision = option.value;
    save(subdivisionSetting, option.value);
  }
  function setSwing(value: number) {
    if (!Number.isFinite(value)) return;
    swing = Math.min(MAX_SWING, Math.max(MIN_SWING, Math.round(value)));
    save(swingSetting, swing);
  }
  function setSound(value: string) {
    const option = soundSetting.options?.find((o) => o.value === value);
    if (!option) return;
    sound = option.value;
    save(soundSetting, option.value);
  }
  function setSilent(value: boolean) {
    silent = value;
    save(silentSetting, value);
  }
  function setVibrate(value: boolean) {
    vibrateOn = value;
    save(vibrateSetting, value);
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

  <!-- Visual beat: the beat number pulses on every beat; subdivisions show as a smaller dot. -->
  <div
    class="pulse"
    class:on={shown !== undefined}
    class:loud={shown?.loud && shown.sub === 0}
    data-testid="metronome-pulse"
    data-beat={shown ? shown.beat + 1 : ''}
    data-sub={shown?.sub ?? ''}
    aria-hidden="true"
  >
    {#key shown?.n}
      {#if shown}
        <span class={shown.sub === 0 ? 'mark beat-mark' : 'mark sub-mark'}>
          {shown.sub === 0 ? shown.beat + 1 : '•'}
        </span>
      {/if}
    {/key}
  </div>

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

  <button
    type="button"
    class="toggle"
    aria-pressed={running}
    data-testid="metronome-toggle"
    onclick={toggle}
  >
    {running ? t('metronome.action.stop') : t('metronome.action.start')}
  </button>

  <AdvancedPanel
    {t}
    tool={t('metronome.name')}
    {features}
    ids={['accents', 'subdivisions', 'silent', 'countIn', 'sound']}
    always={droneStrip !== undefined}
  >
    <Feature {features} id="accents">
      <ol class="beats" aria-label={t('metronome.accents.label')} data-testid="metronome-accents">
        {#each accents as accent, i (i)}
          <li>
            <button
              type="button"
              class="beat {accent}"
              class:now={shown?.beat === i && running}
              data-testid="metronome-beat"
              data-accent={accent}
              data-now={shown?.beat === i && running ? 'true' : undefined}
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

    <Feature {features} id="subdivisions">
      <div class="row">
        <label class="detail">
          <span>{t('metronome.subdivision.label')}</span>
          <select
            value={subdivision}
            data-testid="metronome-subdivision"
            onchange={(e) => setSubdivision(e.currentTarget.value)}
          >
            {#each SUBDIVISIONS as v (v)}
              <option value={v}>{t(`metronome.subdivision.${v}`)}</option>
            {/each}
          </select>
        </label>
        <label class="detail">
          <span>{t('metronome.swing.label', { percent: swing })}</span>
          <input
            type="range"
            min={MIN_SWING}
            max={MAX_SWING}
            step="1"
            value={swing}
            disabled={!swings(subdivision)}
            data-testid="metronome-swing"
            oninput={(e) => setSwing(Number(e.currentTarget.value))}
          />
        </label>
      </div>
      {#if !swings(subdivision)}
        <p class="hint">{t('metronome.swing.hint')}</p>
      {/if}
    </Feature>

    <Feature {features} id="silent">
      <div class="row">
        <label class="check">
          <input
            type="checkbox"
            checked={silent}
            data-testid="metronome-silent"
            onchange={(e) => setSilent(e.currentTarget.checked)}
          />
          <span>{t('metronome.silent.label')}</span>
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={vibrateOn}
            disabled={!vibrationAvailable}
            data-testid="metronome-vibrate"
            onchange={(e) => setVibrate(e.currentTarget.checked)}
          />
          <span>{t('metronome.vibrate.label')}</span>
        </label>
      </div>
      {#if !vibrationAvailable}
        <p class="hint" data-testid="metronome-vibrate-missing">{t('metronome.vibrate.missing')}</p>
      {/if}
    </Feature>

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
    <Feature {features} id="sound">
      <label class="detail">
        <span>{t('metronome.sound.label')}</span>
        <select
          value={sound}
          data-testid="metronome-sound"
          onchange={(e) => setSound(e.currentTarget.value)}
        >
          {#each SOUNDS as v (v)}
            <option value={v}>{t(`metronome.sound.${v}`)}</option>
          {/each}
        </select>
      </label>
    </Feature>

    {#if droneStrip}
      {@const Mini = droneStrip.component}
      <Mini ctx={droneStrip.ctx} hostPlaying={running} />
    {/if}
  </AdvancedPanel>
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
  .pulse {
    display: flex;
    justify-content: center;
    align-items: center;
    align-self: center;
    width: 5rem;
    height: 5rem;
    border: 2px solid var(--shell-border);
    border-radius: 50%;
  }
  /* The loud beat is told apart by a thicker ring and a bigger number, not by colour alone. */
  .pulse.loud {
    border-width: 5px;
    border-color: var(--shell-accent);
  }
  .mark {
    animation: pulse 0.25s ease-out;
  }
  .beat-mark {
    font-size: 2.5rem;
    font-weight: 700;
  }
  .pulse.loud .beat-mark {
    font-size: 3rem;
  }
  .sub-mark {
    font-size: 1.5rem;
    color: var(--shell-muted);
  }
  @keyframes pulse {
    from {
      transform: scale(1.4);
    }
    to {
      transform: scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mark {
      animation: none;
    }
  }
  .beat.now {
    outline: 3px solid var(--shell-text);
    outline-offset: 1px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-end;
    gap: 1rem;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: 2.75rem;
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

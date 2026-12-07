<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { MiniProps } from '../../../core/tools';
  import type { SettingDef, SettingValue } from '../../../core/settings';
  import { MAX_BEATS, MIN_BEATS, accentsFor, type Accent } from '../meter';
  import { createMetronome, type ClickSound } from '../player';
  import {
    accentsSetting,
    beatsSetting,
    soundSetting,
    subdivisionSetting,
    swingSetting,
    tempoSetting,
    unitSetting,
  } from '../settings';
  import type { Subdivision } from '../subdivision';
  import { MAX_TEMPO, MIN_TEMPO, clampTempo } from '../tempo';

  /**
   * Mini click strip (T21, SPEC §9), shown in another tool's tab (Drone). Tempo, meter and
   * on/off; it reads and writes the Metronome's own settings, so both stay in step. Switched on,
   * it clicks while the host tab plays (the host's main Play starts both). Accents, subdivision,
   * swing and click sound follow the Metronome's settings; no count-in and never silent here.
   */
  let { ctx, hostPlaying }: MiniProps = $props();
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, hostId } = ctx;

  let tempo = $state(tempoSetting.default);
  let beats = $state(beatsSetting.default);
  let unit = $state(unitSetting.default);
  let stored = $state<readonly Accent[]>(accentsSetting.default);
  let subdivision = $state<Subdivision>(subdivisionSetting.default);
  let swing = $state(swingSetting.default);
  let sound = $state<ClickSound>(soundSetting.default);
  $effect(() => {
    if (!settings) return;
    const offs = [
      settings.subscribe(tempoSetting, scope, (v) => (tempo = v)),
      settings.subscribe(beatsSetting, scope, (v) => (beats = v)),
      settings.subscribe(unitSetting, scope, (v) => (unit = v)),
      settings.subscribe(accentsSetting, scope, (v) => (stored = v)),
      settings.subscribe(subdivisionSetting, scope, (v) => (subdivision = v)),
      settings.subscribe(swingSetting, scope, (v) => (swing = v)),
      settings.subscribe(soundSetting, scope, (v) => (sound = v)),
    ];
    return () => offs.forEach((off) => off());
  });
  const accents = $derived(accentsFor(stored, beats));

  /** The strip's on/off switch (not a setting: off whenever the tab opens). */
  let on = $state(false);
  let active = false;
  const metronome = audio ? createMetronome(audio) : undefined;

  $effect(() => metronome?.setTempo(tempo));
  $effect(() => metronome?.setMeter(beats, accents));
  $effect(() => metronome?.setSubdivision(subdivision, swing));
  $effect(() => metronome?.setSound(sound));

  function start() {
    if (active || !metronome) return;
    active = true;
    void metronome.start({
      tempo,
      beats,
      accents,
      countInBars: 0,
      subdivision,
      swing,
      sound,
      silent: false,
    });
  }
  function stop() {
    active = false;
    metronome?.stop();
  }

  // Click while switched on and the host plays; only these two values are tracked.
  $effect(() => {
    const want = on && hostPlaying;
    untrack(() => (want ? start() : stop()));
  });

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
    if (!unitSetting.options?.some((o) => o.value === value)) return;
    unit = value;
    save(unitSetting, value);
  }

  onMount(() => {
    // Leaving the host tab (or stopping all sound) silences the click.
    const offStop = audio?.onStop(hostId, stop);
    return () => {
      offStop?.();
      stop();
    };
  });
</script>

<div class="mini" role="group" aria-label={t('metronome.mini.label')} data-testid="mini-click">
  <button
    type="button"
    class="onoff"
    aria-pressed={on}
    data-testid="mini-click-toggle"
    onclick={() => (on = !on)}
  >
    {t('metronome.mini.label')}: {on ? t('metronome.mini.on') : t('metronome.mini.off')}
  </button>
  <div class="tempo">
    <button
      type="button"
      class="step"
      data-testid="mini-click-tempo-down"
      aria-label={t('metronome.action.tempoDown')}
      onclick={() => setTempo(tempo - 1)}>−</button
    >
    <label class="field">
      <span>{t('metronome.tempo.label')}</span>
      <input
        type="number"
        class="bpm"
        min={MIN_TEMPO}
        max={MAX_TEMPO}
        step="1"
        value={tempo}
        data-testid="mini-click-tempo"
        onchange={(e) => setTempo(Number(e.currentTarget.value))}
      />
    </label>
    <button
      type="button"
      class="step"
      data-testid="mini-click-tempo-up"
      aria-label={t('metronome.action.tempoUp')}
      onclick={() => setTempo(tempo + 1)}>+</button
    >
  </div>
  <div class="meter" role="group" aria-label={t('metronome.meter.label')}>
    <select
      value={beats}
      aria-label={t('metronome.meter.beats')}
      data-testid="mini-click-beats"
      onchange={(e) => setBeats(Number(e.currentTarget.value))}
    >
      {#each Array.from({ length: MAX_BEATS - MIN_BEATS + 1 }, (_, i) => i + MIN_BEATS) as b (b)}
        <option value={b}>{b}</option>
      {/each}
    </select>
    <span aria-hidden="true">/</span>
    <select
      value={unit}
      aria-label={t('metronome.meter.unit')}
      data-testid="mini-click-unit"
      onchange={(e) => setUnit(Number(e.currentTarget.value))}
    >
      {#each unitSetting.options ?? [] as o (o.value)}
        <option value={o.value}>{o.value}</option>
      {/each}
    </select>
  </div>
  <p class="hint">{t('metronome.mini.hint')}</p>
</div>

<style>
  .mini {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.5rem 1rem;
    padding: 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .tempo,
  .meter {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    align-items: center;
    font-size: 0.875rem;
  }
  .bpm {
    width: 4.5rem;
    text-align: center;
  }
  select,
  .bpm,
  .step,
  .onoff {
    min-height: 2.75rem;
    font: inherit;
  }
  .step {
    min-width: 2.75rem;
  }
  .onoff {
    padding: 0.25rem 1rem;
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 999px;
    cursor: pointer;
  }
  /* On is told apart by a thicker accent border and the On/Off text, not by colour alone. */
  .onoff[aria-pressed='true'] {
    border: 2px solid var(--shell-accent);
    font-weight: 600;
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  .hint {
    flex-basis: 100%;
    margin: 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

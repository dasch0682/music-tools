<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';
  import { DEFAULT_LANGUAGE, isLanguage } from '../../core/i18n';
  import {
    a4Setting,
    noteNamingSetting,
    transpositionSetting,
    type NoteNamingSetting,
    type Transposition,
  } from '../../core/music';
  import { Feature, More } from '../../ui/features';
  import Needle from './Needle.svelte';
  import { createListener, type ListenStart } from './listener';
  import { readingFor, type TunerReading } from './reading';
  import { sensitivitySetting, thresholdDbFor } from './settings';
  import { createPitchTracker } from './tracker';

  let { ctx }: ToolProps = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, features, toolId } = ctx;

  // Values from the settings cascade (SPEC §5), for this tab's scope.
  let a4 = $state(a4Setting.default);
  let transposition = $state<Transposition>(transpositionSetting.default);
  let naming = $state<NoteNamingSetting>(noteNamingSetting.default);
  let sensitivity = $state(sensitivitySetting.default);
  $effect(() => {
    if (!settings) return;
    const offs = [
      settings.subscribe(a4Setting, scope, (v) => (a4 = v)),
      settings.subscribe(transpositionSetting, scope, (v) => (transposition = v)),
      settings.subscribe(noteNamingSetting, scope, (v) => (naming = v)),
      settings.subscribe(sensitivitySetting, scope, (v) => (sensitivity = v)),
    ];
    return () => offs.forEach((off) => off());
  });

  const thresholdDb = $derived(thresholdDbFor(sensitivity));
  const tracker = createPitchTracker({ thresholdDb: thresholdDbFor(sensitivitySetting.default) });
  $effect(() => tracker.setThreshold(thresholdDb));

  let frequency: number | null = $state(null);
  let level = $state(-Infinity);
  type Status = 'idle' | 'listening' | Exclude<ListenStart, 'ok'>;
  let status = $state<Status>('idle');

  const language = $derived(isLanguage(ctx.language) ? ctx.language : DEFAULT_LANGUAGE);
  const reading: TunerReading | null = $derived(
    frequency === null ? null : readingFor(frequency, { a4, transposition, language, naming }),
  );

  const listener = audio
    ? createListener(audio, (samples, rate, time) => {
        const state = tracker.push(samples, rate, time);
        frequency = state.frequency;
        level = state.levelDb;
      })
    : undefined;

  function stop() {
    listener?.stop();
    tracker.reset();
    frequency = null;
    level = -Infinity;
    status = 'idle';
  }

  async function start() {
    if (!listener) {
      status = 'unavailable';
      return;
    }
    status = 'listening';
    const result = await listener.start();
    if (result !== 'ok') status = result;
  }

  function toggle() {
    if (status === 'listening') stop();
    else void start();
  }

  onMount(() => {
    const offAction = ctx.onAction((id) => {
      if (id === 'toggle') toggle();
    });
    // Leaving the tab (or stopping all sound) also closes the microphone.
    const offStop = audio?.onStop(toolId, stop);
    return () => {
      offAction();
      offStop?.();
      stop();
    };
  });

  function setSensitivity(value: number) {
    sensitivity = value;
    if (settings) void settings.set(sensitivitySetting, 'tool', value, scope);
  }

  const centsText = (c: number) => `${c > 0 ? '+' : c < 0 ? '−' : '±'}${Math.abs(Math.round(c))}`;
  const needleLabel = $derived(
    reading ? t('tuner.needle.value', { cents: centsText(reading.cents) }) : t('tuner.needle.idle'),
  );
  // Input level as a share of the meter (−90 … 0 dBFS).
  const meter = (db: number) => Math.max(0, Math.min(100, ((db + 90) / 90) * 100));
  const message = $derived(
    status === 'listening'
      ? reading
        ? reading.inTune
          ? t('tuner.status.inTune')
          : reading.cents < 0
            ? t('tuner.status.flat')
            : t('tuner.status.sharp')
        : t('tuner.status.waiting')
      : status === 'idle'
        ? t('tuner.status.idle')
        : t(`tuner.error.${status}`),
  );
</script>

<section class="tuner" data-testid="tuner">
  <p class="status" data-testid="tuner-status" aria-live="polite">{message}</p>

  <Feature {features} id="note">
    <p class="note" data-testid="tuner-note" aria-label={t('tuner.note.label')}>
      {#if reading}
        <span class="name">{reading.name}</span><span class="octave">{reading.octave}</span>
      {:else}
        <span class="name placeholder">–</span>
      {/if}
    </p>
  </Feature>

  <Feature {features} id="needle">
    <Needle cents={reading ? reading.cents : null} label={needleLabel} />
  </Feature>

  <button
    type="button"
    class="toggle"
    aria-pressed={status === 'listening'}
    data-testid="tuner-toggle"
    onclick={toggle}
  >
    {status === 'listening' ? t('tuner.action.stop') : t('tuner.action.listen')}
  </button>

  <More {features} {t}>
    <Feature {features} id="cents">
      <p class="detail" data-testid="tuner-cents">
        {#if reading}
          {t('tuner.cents.value', { cents: centsText(reading.cents) })} ·
          {t('tuner.cents.hz', { hz: reading.frequency.toFixed(1) })}
        {:else}
          {t('tuner.cents.none')}
        {/if}
      </p>
    </Feature>

    <Feature {features} id="sensitivity">
      <label class="detail">
        <span>{t('tuner.sensitivity.value', { value: sensitivity })}</span>
        <input
          type="range"
          min={sensitivitySetting.min}
          max={sensitivitySetting.max}
          step={sensitivitySetting.step}
          value={sensitivity}
          data-testid="tuner-sensitivity"
          oninput={(e) => setSensitivity(Number(e.currentTarget.value))}
        />
      </label>
      <div
        class="meter"
        role="meter"
        aria-label={t('tuner.level.label')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(meter(level))}
        data-testid="tuner-level"
      >
        <span class="fill" style:width={`${meter(level)}%`}></span>
        <span class="mark" style:left={`${meter(thresholdDb)}%`}></span>
      </div>
      <p class="hint">{t('tuner.level.hint')}</p>
    </Feature>

    <Feature {features} id="reference">
      <p class="detail" data-testid="tuner-reference">
        {t('tuner.reference.a4', { hz: a4 })} ·
        {t(`core.music.transposition.${transposition}`)}
      </p>
      <p class="hint">{t('tuner.reference.hint')}</p>
    </Feature>
  </More>
</section>

<style>
  .tuner {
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
  .note {
    margin: 0;
    font-size: 4rem;
    line-height: 1.1;
    font-weight: 600;
  }
  .octave {
    font-size: 0.4em;
    vertical-align: sub;
    color: var(--shell-muted);
  }
  .placeholder {
    color: var(--shell-muted);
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
  .toggle:focus-visible {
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
  .detail input {
    width: 100%;
    max-width: 20rem;
  }
  .meter {
    position: relative;
    height: 0.5rem;
    max-width: 20rem;
    margin: 0 auto;
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 0.25rem;
    overflow: hidden;
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: var(--shell-muted);
  }
  .mark {
    position: absolute;
    top: 0;
    bottom: 0;
    width: 2px;
    background: var(--shell-accent);
  }
  .hint {
    margin: 0.25rem 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

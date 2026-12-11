<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';
  import { DEFAULT_LANGUAGE, isLanguage } from '../../core/i18n';
  import {
    a4Setting,
    concertToWritten,
    noteNamingSetting,
    pitchClassName,
    transpositionSetting,
    writtenToConcert,
    type NoteNamingSetting,
    type Transposition,
  } from '../../core/music';
  import { AdvancedPanel } from '../../ui/advanced';
  import { Feature } from '../../ui/features';
  import Needle from './Needle.svelte';
  import { createListener, type ListenStart } from './listener';
  import {
    DEFAULT_PLAY_OCTAVE,
    DEFAULT_PLAY_PITCH_CLASS,
    PLAY_OCTAVES,
    createTonePlayer,
    playFrequency,
    writtenMidi,
    type PlayStart,
  } from './player';
  import { IN_TUNE_CENTS, readingFor, type TunerReading } from './reading';
  import { sensitivitySetting, thresholdDbFor, tuningSetting } from './settings';
  import { createPitchTracker } from './tracker';
  import { CHROMATIC, TUNINGS, nearestString, tuningById } from './tunings';

  let { ctx }: ToolProps = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, features, toolId } = ctx;

  // Values from the settings cascade (SPEC §5), for this tab's scope.
  let a4 = $state(a4Setting.default);
  let transposition = $state<Transposition>(transpositionSetting.default);
  let naming = $state<NoteNamingSetting>(noteNamingSetting.default);
  let sensitivity = $state(sensitivitySetting.default);
  let tuningId = $state(tuningSetting.default);
  $effect(() => {
    if (!settings) return;
    const offs = [
      settings.subscribe(a4Setting, scope, (v) => (a4 = v)),
      settings.subscribe(transpositionSetting, scope, (v) => (transposition = v)),
      settings.subscribe(noteNamingSetting, scope, (v) => (naming = v)),
      settings.subscribe(sensitivitySetting, scope, (v) => (sensitivity = v)),
      settings.subscribe(tuningSetting, scope, (v) => (tuningId = v)),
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

  // String preset (T16): target strings, and the one nearest to the measured pitch.
  const tuning = $derived(tuningById(tuningId));
  const detected = $derived(
    tuning && frequency !== null ? nearestString(frequency, tuning, a4) : null,
  );
  /** Offset shown by needle, status and cents: from the target string when a preset is chosen. */
  const offset = $derived(detected ? detected.cents : reading ? reading.cents : null);
  const offsetInTune = $derived(offset !== null && Math.abs(offset) <= IN_TUNE_CENTS);
  const stringName = (concertMidi: number) => {
    const written = concertToWritten(concertMidi, transposition);
    const name = pitchClassName(written, { language, naming });
    return `${name}${Math.floor(written / 12) - 1}`;
  };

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

  function toggleListen() {
    if (status === 'listening') stop();
    else void start();
  }

  // Play mode (T17): sound a reference note. Separate from Listen: never both at once.
  type Mode = 'listen' | 'play';
  // svelte-ignore state_referenced_locally
  let mode = $state<Mode>(ctx.mode === 'play' ? 'play' : 'listen');
  let pitchClass = $state(DEFAULT_PLAY_PITCH_CLASS);
  let octave = $state(DEFAULT_PLAY_OCTAVE);
  type PlayStatus = 'idle' | 'playing' | Exclude<PlayStart, 'ok'>;
  let playStatus = $state<PlayStatus>('idle');
  const player = audio ? createTonePlayer(audio) : undefined;
  const target = $derived(playFrequency(pitchClass, octave, transposition, a4));
  const targetName = $derived(stringName(writtenToConcert(writtenMidi(pitchClass, octave), transposition)));
  $effect(() => {
    if (playStatus === 'playing') player?.setFrequency(target);
  });

  function stopTone() {
    player?.stop();
    playStatus = 'idle';
  }

  async function play() {
    if (!player) {
      playStatus = 'unavailable';
      return;
    }
    playStatus = 'playing';
    const result = await player.start(target);
    if (result !== 'ok') playStatus = result;
  }

  function togglePlay() {
    if (playStatus === 'playing') stopTone();
    else void play();
  }

  function setMode(id: Mode) {
    if (id === mode) return;
    stop();
    stopTone();
    mode = id;
    ctx.setMode(id);
  }

  function stopAll() {
    stop();
    stopTone();
  }

  onMount(() => {
    const offAction = ctx.onAction((id) => {
      if (id !== 'toggle') return;
      if (mode === 'play') togglePlay();
      else toggleListen();
    });
    // Leaving the tab (or stopping all sound) also closes the microphone and silences the tone.
    const offStop = audio?.onStop(toolId, stopAll);
    return () => {
      offAction();
      offStop?.();
      stopAll();
    };
  });

  function setSensitivity(value: number) {
    sensitivity = value;
    if (settings) void settings.set(sensitivitySetting, 'tool', value, scope);
  }

  function setTuning(value: string) {
    tuningId = value;
    if (settings) void settings.set(tuningSetting, 'tool', value, scope);
  }

  function setA4(value: number) {
    a4 = value;
    if (settings) void settings.set(a4Setting, 'tool', value, scope);
  }
  const a4Min = a4Setting.min ?? a4Setting.default;
  const a4Max = a4Setting.max ?? a4Setting.default;
  const a4Options = Array.from({ length: a4Max - a4Min + 1 }, (_, i) => a4Min + i);

  const centsText = (c: number) => `${c > 0 ? '+' : c < 0 ? '−' : '±'}${Math.abs(Math.round(c))}`;
  const needleLabel = $derived(
    offset !== null ? t('tuner.needle.value', { cents: centsText(offset) }) : t('tuner.needle.idle'),
  );
  // Input level as a share of the meter (−90 … 0 dBFS).
  const meter = (db: number) => Math.max(0, Math.min(100, ((db + 90) / 90) * 100));
  const playMessage = $derived(
    playStatus === 'playing'
      ? t('tuner.play.playing', { note: targetName })
      : playStatus === 'idle'
        ? t('tuner.play.idle')
        : t(`tuner.play.error.${playStatus}`),
  );
  const listenMessage = $derived(
    status === 'listening'
      ? offset !== null
        ? offsetInTune
          ? t('tuner.status.inTune')
          : offset < 0
            ? t('tuner.status.flat')
            : t('tuner.status.sharp')
        : t('tuner.status.waiting')
      : status === 'idle'
        ? t('tuner.status.idle')
        : t(`tuner.error.${status}`),
  );
  const message = $derived(mode === 'play' ? playMessage : listenMessage);
</script>

<section class="tuner" data-testid="tuner">
  <div class="modes" role="group" aria-label={t('tuner.mode.label')}>
    {#each ['listen', 'play'] as const as id (id)}
      <button
        type="button"
        class="mode"
        aria-pressed={mode === id}
        data-testid={`tuner-mode-${id}`}
        onclick={() => setMode(id)}
      >
        {t(`tuner.mode.${id}`)}
      </button>
    {/each}
  </div>

  <p class="status" data-testid="tuner-status" aria-live="polite">{message}</p>

  {#if mode === 'play'}
    <div class="play" data-testid="tuner-play">
      <div class="pickers">
        <label class="detail">
          <span>{t('tuner.play.note')}</span>
          <select
            value={pitchClass}
            data-testid="tuner-play-note"
            onchange={(e) => (pitchClass = Number(e.currentTarget.value))}
          >
            {#each Array.from({ length: 12 }, (_, i) => i) as pc (pc)}
              <option value={pc}>{pitchClassName(pc, { language, naming })}</option>
            {/each}
          </select>
        </label>
        <label class="detail">
          <span>{t('tuner.play.octave')}</span>
          <select
            value={octave}
            data-testid="tuner-play-octave"
            onchange={(e) => (octave = Number(e.currentTarget.value))}
          >
            {#each PLAY_OCTAVES as o (o)}
              <option value={o}>{o}</option>
            {/each}
          </select>
        </label>
      </div>
      <p class="hint" data-testid="tuner-play-frequency">
        {t('tuner.play.target', { note: targetName, hz: target.toFixed(1) })}
      </p>
      <button
        type="button"
        class="toggle"
        aria-pressed={playStatus === 'playing'}
        data-testid="tuner-play-toggle"
        onclick={togglePlay}
      >
        {playStatus === 'playing' ? t('tuner.action.stop') : t('tuner.action.play')}
      </button>
    </div>
  {:else}

  <Feature {features} id="note">
    <p class="note" data-testid="tuner-note" role="group" aria-label={t('tuner.note.label')}>
      {#if reading}
        <span class="name">{reading.name}</span><span class="octave">{reading.octave}</span>
      {:else}
        <span class="name placeholder">–</span>
      {/if}
    </p>
  </Feature>

  <Feature {features} id="needle">
    <Needle cents={offset} label={needleLabel} />
  </Feature>

  <Feature {features} id="cents">
    <p class="detail" data-testid="tuner-cents">
      {#if reading}
        {t('tuner.cents.value', { cents: centsText(offset ?? reading.cents) })} ·
        {t('tuner.cents.hz', { hz: reading.frequency.toFixed(1) })}
      {:else}
        {t('tuner.cents.none')}
      {/if}
    </p>
  </Feature>

  <Feature {features} id="strings">
    <label class="detail">
      <span>{t('tuner.strings.label')}</span>
      <select
        value={tuningId}
        data-testid="tuner-tuning"
        onchange={(e) => setTuning(e.currentTarget.value)}
      >
        <option value={CHROMATIC}>{t('tuner.tuning.chromatic')}</option>
        {#each TUNINGS as option (option.id)}
          <option value={option.id}>{t(option.labelKey)}</option>
        {/each}
      </select>
    </label>
    {#if tuning}
      <ol class="strings" data-testid="tuner-strings" aria-label={t('tuner.strings.targets')}>
        {#each tuning.strings as midi, i (i)}
          <li
            class="string"
            class:detected={detected?.index === i}
            aria-current={detected?.index === i ? 'true' : undefined}
            data-testid="tuner-string"
          >
            {stringName(midi)}
          </li>
        {/each}
      </ol>
      <p class="hint" data-testid="tuner-detected" aria-live="polite">
        {detected
          ? t('tuner.strings.detected', { note: stringName(detected.midi) })
          : t('tuner.strings.none')}
      </p>
    {/if}
  </Feature>

  <button
    type="button"
    class="toggle"
    aria-pressed={status === 'listening'}
    data-testid="tuner-toggle"
    onclick={toggleListen}
  >
    {status === 'listening' ? t('tuner.action.stop') : t('tuner.action.listen')}
  </button>
  {/if}

  <AdvancedPanel
    {t}
    tool={t('tuner.name')}
    {features}
    ids={mode === 'listen' ? ['sensitivity', 'reference'] : ['reference']}
  >
    {#if mode === 'listen'}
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
    {/if}

    <Feature {features} id="reference">
      <label class="detail">
        <span>{t('tuner.advanced.a4')}</span>
        <select value={a4} data-testid="tuner-a4" onchange={(e) => setA4(Number(e.currentTarget.value))}>
          {#each a4Options as hz (hz)}
            <option value={hz}>{t('tuner.cents.hz', { hz })}</option>
          {/each}
        </select>
      </label>
      <p class="detail" data-testid="tuner-reference">
        {t('tuner.reference.a4', { hz: a4 })} ·
        {t(`core.music.transposition.${transposition}`)}
      </p>
      <p class="hint">{t('tuner.advanced.hint')}</p>
    </Feature>
  </AdvancedPanel>
</section>

<style>
  .tuner {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    /* Tight vertical rhythm: the essentials fit a 360x740 phone (SPEC §13 D22). */
    gap: 0.5rem;
    max-width: 32rem;
    margin: 0 auto;
    text-align: center;
  }
  .modes {
    display: flex;
    justify-content: center;
    gap: 0.25rem;
  }
  .mode {
    min-height: 2.75rem;
    min-width: 6rem;
    padding: 0.25rem 1rem;
    font: inherit;
    color: var(--shell-muted);
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 999px;
    cursor: pointer;
  }
  .mode[aria-pressed='true'] {
    color: var(--shell-text);
    font-weight: 600;
    border: 2px solid var(--shell-accent);
  }
  .mode:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  .play {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .pickers {
    display: flex;
    justify-content: center;
    gap: 1rem;
  }
  .status {
    margin: 0;
    min-height: 1.5em;
    color: var(--shell-muted);
  }
  .note {
    margin: 0;
    font-size: 3rem;
    line-height: 1;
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
  .tuner > .detail,
  .tuner > .hint {
    margin: 0;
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
  .strings {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .string {
    box-sizing: border-box;
    min-width: 2.75rem;
    padding: 0.25rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    color: var(--shell-muted);
  }
  .string.detected {
    color: var(--shell-text);
    font-weight: 700;
    border: 2px solid var(--shell-accent);
  }
  .hint {
    margin: 0.25rem 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';
  import type { SettingDef, SettingValue } from '../../core/settings';
  import { DEFAULT_LANGUAGE, isLanguage } from '../../core/i18n';
  import {
    a4Setting,
    getTemperament,
    noteName,
    noteNamingSetting,
    pitchClassName,
    temperamentSetting,
    transpositionSetting,
    type NoteNamingSetting,
    type Transposition,
  } from '../../core/music';
  import { Feature, More } from '../../ui/features';
  import { ACTIONS, MessageAction } from '../../ui/settings';
  import { DRONE_OCTAVES, droneFrequency, writtenMidi } from './pitch';
  import { createDronePlayer, type DroneStart } from './player';
  import {
    MAX_FADE,
    fadeInSetting,
    fadeOutSetting,
    noteSetting,
    octaveSetting,
    soundSetting,
    volumeSetting,
  } from './settings';
  import { DRONE_SOUNDS, isDroneSound, type DroneSound } from './voices';

  let { ctx }: ToolProps = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, features, toolId, mini } = ctx;

  // Values from the settings cascade (SPEC §5), for this tab's scope.
  let a4 = $state(a4Setting.default);
  let transposition = $state<Transposition>(transpositionSetting.default);
  let naming = $state<NoteNamingSetting>(noteNamingSetting.default);
  let temperamentId = $state(temperamentSetting.default);
  let pitchClass = $state(noteSetting.default);
  let octave = $state(octaveSetting.default);
  let sound = $state<DroneSound>(soundSetting.default);
  let volume = $state(volumeSetting.default);
  let fadeIn = $state(fadeInSetting.default);
  let fadeOut = $state(fadeOutSetting.default);
  $effect(() => {
    if (!settings) return;
    const offs = [
      settings.subscribe(a4Setting, scope, (v) => (a4 = v)),
      settings.subscribe(transpositionSetting, scope, (v) => (transposition = v)),
      settings.subscribe(noteNamingSetting, scope, (v) => (naming = v)),
      settings.subscribe(temperamentSetting, scope, (v) => (temperamentId = v)),
      settings.subscribe(noteSetting, scope, (v) => (pitchClass = v)),
      settings.subscribe(octaveSetting, scope, (v) => (octave = v)),
      settings.subscribe(soundSetting, scope, (v) => (sound = v)),
      settings.subscribe(volumeSetting, scope, (v) => (volume = v)),
      settings.subscribe(fadeInSetting, scope, (v) => (fadeIn = v)),
      settings.subscribe(fadeOutSetting, scope, (v) => (fadeOut = v)),
    ];
    return () => offs.forEach((off) => off());
  });

  const language = $derived(isLanguage(ctx.language) ? ctx.language : DEFAULT_LANGUAGE);
  const temperament = $derived(getTemperament(temperamentId));
  const frequency = $derived(droneFrequency(pitchClass, octave, transposition, a4, temperament));
  /** Written note with octave, as the player reads it on their part. */
  const noteLabel = $derived(
    noteName(writtenMidi(pitchClass, octave), { language, naming, octave: true }),
  );

  type Status = 'idle' | 'playing' | Exclude<DroneStart, 'ok'>;
  let status = $state<Status>('idle');
  /** Mini click strip (T21): the Metronome's, through the shell; clicks along with Play. */
  const clickStrip = mini?.('metronome');
  const player = audio ? createDronePlayer(audio) : undefined;

  // Changes reach a sounding drone at once (no effect while silent). Only the value is tracked,
  // so starting does not re-run these and cut the fade-in short.
  $effect(() => player?.setFrequency(frequency));
  $effect(() => player?.setVolume(volume));
  $effect(() => player?.setSound(sound));

  /** Silence at once (leaving the tab) or with the fade-out (Stop button, hands-free key). */
  function stop(fade = 0) {
    player?.stop(fade);
    status = 'idle';
  }

  async function start() {
    if (!player) {
      status = 'unavailable';
      return;
    }
    status = 'playing';
    const result = await player.start({ frequency, sound, volume, fadeIn });
    if (result !== 'ok') status = result;
  }

  function toggle() {
    if (status === 'playing') stop(fadeOut);
    else void start();
  }

  function save<T extends SettingValue>(def: SettingDef<T>, value: T) {
    if (settings) void settings.set(def, 'tool', value, scope);
  }
  function setPitchClass(value: number) {
    if (!Number.isInteger(value) || value < 0 || value > 11) return;
    pitchClass = value;
    save(noteSetting, value);
  }
  function setOctave(value: number) {
    if (!DRONE_OCTAVES.includes(value)) return;
    octave = value;
    save(octaveSetting, value);
  }
  function setSound(value: string) {
    if (!isDroneSound(value)) return;
    sound = value;
    save(soundSetting, value);
  }
  function setVolume(value: number) {
    if (!Number.isFinite(value)) return;
    volume = Math.min(100, Math.max(0, Math.round(value)));
    save(volumeSetting, volume);
  }
  const clampFade = (value: number) => Math.min(MAX_FADE, Math.max(0, Math.round(value * 10) / 10));
  function setFadeIn(value: number) {
    if (!Number.isFinite(value)) return;
    fadeIn = clampFade(value);
    save(fadeInSetting, fadeIn);
  }
  function setFadeOut(value: number) {
    if (!Number.isFinite(value)) return;
    fadeOut = clampFade(value);
    save(fadeOutSetting, fadeOut);
  }

  onMount(() => {
    const offAction = ctx.onAction((id) => {
      if (id === 'toggle') toggle();
    });
    // Leaving the tab (or stopping all sound) silences the drone at once.
    const offStop = audio?.onStop(toolId, () => stop());
    return () => {
      offAction();
      offStop?.();
      stop();
    };
  });

  const message = $derived(
    status === 'playing'
      ? t('drone.status.playing', { note: noteLabel })
      : status === 'idle'
        ? t('drone.status.idle')
        : t(`drone.error.${status}`),
  );
</script>

<section class="drone" data-testid="drone">
  <p class="status" data-testid="drone-status" aria-live="polite">{message}</p>

  <Feature {features} id="note">
    <div class="row" role="group" aria-label={t('drone.note.group')}>
      <label class="detail">
        <span>{t('drone.note.label')}</span>
        <select
          value={pitchClass}
          data-testid="drone-note"
          onchange={(e) => setPitchClass(Number(e.currentTarget.value))}
        >
          {#each Array.from({ length: 12 }, (_, i) => i) as pc (pc)}
            <option value={pc}>{pitchClassName(pc, { language, naming })}</option>
          {/each}
        </select>
      </label>
      <label class="detail">
        <span>{t('drone.octave.label')}</span>
        <select
          value={octave}
          data-testid="drone-octave"
          onchange={(e) => setOctave(Number(e.currentTarget.value))}
        >
          {#each DRONE_OCTAVES as o (o)}
            <option value={o}>{o}</option>
          {/each}
        </select>
      </label>
    </div>
    <p class="hint" data-testid="drone-frequency">
      {t('drone.note.target', { note: noteLabel, hz: frequency.toFixed(1) })}
    </p>
  </Feature>

  <Feature {features} id="sound">
    <label class="detail">
      <span>{t('drone.sound.label')}</span>
      <select
        value={sound}
        data-testid="drone-sound"
        onchange={(e) => setSound(e.currentTarget.value)}
      >
        {#each DRONE_SOUNDS as v (v)}
          <option value={v}>{t(`drone.sound.${v}`)}</option>
        {/each}
      </select>
    </label>
  </Feature>

  <Feature {features} id="volume">
    <label class="detail">
      <span>{t('drone.volume.label', { value: volume })}</span>
      <input
        type="range"
        class="slider"
        min="0"
        max="100"
        step="1"
        value={volume}
        data-testid="drone-volume"
        oninput={(e) => setVolume(Number(e.currentTarget.value))}
      />
    </label>
  </Feature>

  {#if clickStrip}
    {@const Mini = clickStrip.component}
    <Mini ctx={clickStrip.ctx} hostPlaying={status === 'playing'} />
  {/if}

  <button
    type="button"
    class="toggle"
    aria-pressed={status === 'playing'}
    data-testid="drone-toggle"
    onclick={toggle}
  >
    {status === 'playing' ? t('drone.action.stop') : t('drone.action.play')}
  </button>

  <More {features} {t}>
    <Feature {features} id="fade">
      <div class="row">
        <label class="detail">
          <span>{t('drone.fade.in')}</span>
          <input
            type="number"
            class="seconds"
            min="0"
            max={MAX_FADE}
            step="0.1"
            value={fadeIn}
            data-testid="drone-fade-in"
            onchange={(e) => setFadeIn(Number(e.currentTarget.value))}
          />
        </label>
        <label class="detail">
          <span>{t('drone.fade.out')}</span>
          <input
            type="number"
            class="seconds"
            min="0"
            max={MAX_FADE}
            step="0.1"
            value={fadeOut}
            data-testid="drone-fade-out"
            onchange={(e) => setFadeOut(Number(e.currentTarget.value))}
          />
        </label>
      </div>
      <p class="hint">{t('drone.fade.hint')}</p>
    </Feature>
    <Feature {features} id="reference">
      <p class="detail" data-testid="drone-reference">
        {t('drone.reference.a4', { hz: a4 })} ·
        {t(`core.music.temperament.${temperament.id}`)} ·
        {t(`core.music.transposition.${transposition}`)}
      </p>
      <p class="hint">{t('drone.reference.hint')}</p>
      <MessageAction {t} action={ACTIONS.music} testid="drone-reference-action" />
    </Feature>
  </More>
</section>

<style>
  .drone {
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
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: flex-end;
    gap: 1rem;
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    align-items: center;
    margin: 0.5rem 0;
  }
  select,
  .seconds {
    min-height: 2.75rem;
    font: inherit;
  }
  .seconds {
    width: 6rem;
    text-align: center;
  }
  .slider {
    width: 100%;
    max-width: 20rem;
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
  .hint {
    margin: 0.25rem 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

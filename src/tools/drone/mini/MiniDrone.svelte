<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { MiniProps } from '../../../core/tools';
  import { DEFAULT_LANGUAGE, isLanguage } from '../../../core/i18n';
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
  } from '../../../core/music';
  import { droneFrequency, writtenMidi } from '../pitch';
  import { createDronePlayer } from '../player';
  import {
    fadeInSetting,
    fadeOutSetting,
    noteSetting,
    octaveSetting,
    soundSetting,
    volumeSetting,
  } from '../settings';
  import type { DroneSound } from '../voices';

  /**
   * Mini drone strip (T21, SPEC §9), shown in another tool's tab (Metronome). Note and on/off;
   * it reads and writes the Drone's own settings, so both stay in step. Switched on, it sounds
   * while the host tab plays (the host's main Start starts both). Octave, sound, volume, fades,
   * A4, temperament and transposition follow the Drone's settings.
   */
  let { ctx, hostPlaying }: MiniProps = $props();
  // svelte-ignore state_referenced_locally
  const { t, settings, audio, scope, hostId } = ctx;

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
  const noteLabel = $derived(
    noteName(writtenMidi(pitchClass, octave), { language, naming, octave: true }),
  );

  /** The strip's on/off switch (not a setting: off whenever the tab opens). */
  let on = $state(false);
  let active = false;
  const player = audio ? createDronePlayer(audio) : undefined;

  $effect(() => player?.setFrequency(frequency));
  $effect(() => player?.setVolume(volume));
  $effect(() => player?.setSound(sound));

  function start() {
    if (active || !player) return;
    active = true;
    void player.start({ frequency, sound, volume, fadeIn });
  }
  /** With the fade-out when the host stops or the strip is switched off; at once on leaving. */
  function stop(fade = 0) {
    active = false;
    player?.stop(fade);
  }

  // Sound while switched on and the host plays; only these two values are tracked.
  $effect(() => {
    const want = on && hostPlaying;
    untrack(() => (want ? start() : stop(fadeOut)));
  });

  function setPitchClass(value: number) {
    if (!Number.isInteger(value) || value < 0 || value > 11) return;
    pitchClass = value;
    if (settings) void settings.set(noteSetting, 'tool', value, scope);
  }

  onMount(() => {
    // Leaving the host tab (or stopping all sound) silences the drone at once.
    const offStop = audio?.onStop(hostId, () => stop());
    return () => {
      offStop?.();
      stop();
    };
  });
</script>

<div class="mini" role="group" aria-label={t('drone.mini.label')} data-testid="mini-drone">
  <button
    type="button"
    class="onoff"
    aria-pressed={on}
    data-testid="mini-drone-toggle"
    onclick={() => (on = !on)}
  >
    {t('drone.mini.label')}: {on ? t('drone.mini.on') : t('drone.mini.off')}
  </button>
  <label class="field">
    <span>{t('drone.note.label')}</span>
    <select
      value={pitchClass}
      data-testid="mini-drone-note"
      onchange={(e) => setPitchClass(Number(e.currentTarget.value))}
    >
      {#each Array.from({ length: 12 }, (_, i) => i) as pc (pc)}
        <option value={pc}>{pitchClassName(pc, { language, naming })}</option>
      {/each}
    </select>
  </label>
  <span class="detail" data-testid="mini-drone-target">
    {t('drone.note.target', { note: noteLabel, hz: frequency.toFixed(1) })}
  </span>
  <p class="hint">{t('drone.mini.hint')}</p>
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
  .field {
    display: flex;
    flex-direction: column;
    align-items: center;
    font-size: 0.875rem;
  }
  select,
  .onoff {
    min-height: 2.75rem;
    font: inherit;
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
  .detail {
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
  .hint {
    flex-basis: 100%;
    margin: 0;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
</style>

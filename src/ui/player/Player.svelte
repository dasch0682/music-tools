<script lang="ts">
  import { untrack } from 'svelte';
  import type { AudioCoreApi } from '../../core/audio';
  import type { Translate } from '../../core/i18n';
  import {
    SPEED_DEFAULT,
    SPEED_MAX,
    SPEED_MIN,
    SPEED_STEP,
    WAVEFORM_COLUMNS,
    applySpeed,
    browserDecoder,
    clampSpeed,
    computePeaks,
    createPlayerControl,
    formatTime,
    keepsPitch,
    loopRange,
    openSource,
    saveLoopAsNew,
    startTime,
    type Decoder,
    type Peak,
    type PlayerSource,
  } from '../../core/player';
  import { isDataError, type DataId, type StorageApi } from '../../core/storage';
  import { SpaceBlocked } from '../cleanup';
  import Waveform from './Waveform.svelte';

  interface Props {
    t: Translate;
    /** What to play: stored data by id, or a picked file that is not stored. */
    source: PlayerSource | undefined;
    /** Needed for stored data and for saving edits. */
    storage?: StorageApi | undefined;
    /** With `owner`: playback stops when the shell stops that tool (leaving its tab). */
    audio?: AudioCoreApi | undefined;
    /** Tool id that owns this player (for "stop on leave"). */
    owner?: string | undefined;
    /** Decodes files for the waveform and edits; default: the browser's Web Audio. */
    decoder?: Decoder | undefined;
    /** Playback speed, pitch kept (1 = normal). Bindable. */
    speed?: number;
    /**
     * Called with the id of NEW data after "Save loop as new clip" (the source is never
     * changed). The caller points an item at it. No save button when omitted.
     */
    onSaved?: ((id: DataId) => void) | undefined;
    /** Opens the cleanup helper when the data space is full; default: the shell's. */
    onCleanup?: (() => void) | undefined;
  }
  let {
    t,
    source,
    storage,
    audio,
    owner,
    decoder = browserDecoder(),
    speed = $bindable(SPEED_DEFAULT),
    onSaved,
    onCleanup,
  }: Props = $props();

  const uid = $props.id();
  const speedId = `player-speed-${uid}`;

  type LoadState = 'empty' | 'loading' | 'ready' | 'not-found' | 'error';

  let media: HTMLAudioElement | undefined = $state();
  let url: string | undefined = $state();
  /** Bytes of the current source while it is shown (never stored by the Player). */
  let blob: Blob | undefined;
  let load: LoadState = $state('empty');
  let playError = $state(false);
  let peaks: Peak[] = $state([]);
  let decodedDuration = $state(0);
  let mediaDuration = $state(0);
  // Some recorded files report no duration to the media element: the decoded one wins.
  const duration = $derived(decodedDuration > 0 ? decodedDuration : mediaDuration);
  let current = $state(0);
  let playing = $state(false);
  let pointA: number | undefined = $state();
  let pointB: number | undefined = $state();
  let looping = $state(false);
  const loop = $derived(loopRange(pointA, pointB, duration));
  const activeLoop = $derived(looping ? loop : undefined);
  type SaveState = 'idle' | 'saving' | 'saved' | 'space' | 'file' | 'error';
  let save: SaveState = $state('idle');

  const control = $derived(
    media
      ? createPlayerControl(
          media,
          () => duration,
          () => activeLoop,
        )
      : undefined,
  );
  const pitchKept = $derived(media ? keepsPitch(media) : true);

  function reset() {
    blob = undefined;
    url = undefined;
    peaks = [];
    decodedDuration = 0;
    mediaDuration = 0;
    current = 0;
    playing = false;
    playError = false;
    pointA = undefined;
    pointB = undefined;
    looping = false;
    save = 'idle';
  }

  // Open the source: stored data through the store (by id), or the picked file as is.
  $effect(() => {
    const src = source;
    const store = storage;
    untrack(reset);
    if (!src) {
      load = 'empty';
      return;
    }
    load = 'loading';
    let live = true;
    let objectUrl: string | undefined;
    openSource(store, src).then(
      (opened) => {
        if (!live) return;
        blob = opened.blob;
        objectUrl = URL.createObjectURL(opened.blob);
        url = objectUrl;
        load = 'ready';
        const decode = untrack(() => decoder);
        decode?.(opened.blob).then(
          (d) => {
            if (!live) return;
            peaks = computePeaks(d.channels, WAVEFORM_COLUMNS);
            decodedDuration = d.duration;
          },
          () => undefined, // not decodable: it may still play, without a waveform
        );
      },
      (e: unknown) => {
        if (live) load = isDataError(e, 'not-found') ? 'not-found' : 'error';
      },
    );
    return () => {
      live = false;
      untrack(() => media)?.pause();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  });

  // Speed with pitch kept; again after a new source (it resets the element's rate).
  $effect(() => {
    void url;
    if (media) applySpeed(media, speed);
  });

  // While playing: follow the position and keep the A–B loop, every frame.
  $effect(() => {
    const c = control;
    if (!playing || !c) return;
    let id = 0;
    const frame = () => {
      current = c.tick();
      id = requestAnimationFrame(frame);
    };
    frame();
    return () => cancelAnimationFrame(id);
  });

  // Stop on leave: the shell stops the owning tool when its tab is left (SPEC §3).
  $effect(() => {
    if (!audio || !owner) return;
    return audio.onStop(owner, () => untrack(() => control)?.pause());
  });

  async function toggle() {
    if (!control) return;
    if (playing) {
      control.pause();
      return;
    }
    playError = false;
    try {
      await control.play();
    } catch {
      playError = true;
    }
  }

  function seek(time: number) {
    control?.seek(time);
    current = media?.currentTime ?? time;
  }

  function setSpeed(value: number) {
    speed = clampSpeed(value);
  }

  function toggleLoop() {
    if (!loop) return;
    looping = !looping;
    if (looping) {
      const at = startTime(current, loop);
      if (at !== current) seek(at);
    }
  }

  function clearLoop() {
    pointA = undefined;
    pointB = undefined;
    looping = false;
  }

  async function saveLoop() {
    if (!storage || !decoder || !blob || !loop || !onSaved) return;
    save = 'saving';
    try {
      const id = await saveLoopAsNew(storage, decoder, blob, loop);
      save = 'saved';
      onSaved(id);
    } catch (e) {
      save = isDataError(e, 'space-limit')
        ? 'space'
        : isDataError(e, 'file-limit')
          ? 'file'
          : 'error';
    }
  }

  function onMeta() {
    const d = media?.duration ?? 0;
    mediaDuration = Number.isFinite(d) && d > 0 ? d : 0;
  }
</script>

<!--
  Shared Player (T22) for Recorder and Looper: waveform with seek, speed with pitch kept, A–B
  loop. Plays stored data (by id) or a picked file; edits are stored as new data (SPEC §13 D9).
-->
<section class="player" data-testid="player" aria-label={t('player.label')}>
  <audio
    bind:this={media}
    src={url}
    preload="auto"
    onloadedmetadata={onMeta}
    ondurationchange={onMeta}
    onplay={() => (playing = true)}
    onpause={() => (playing = false)}
    onended={() => (playing = false)}
    ontimeupdate={() => (current = control?.tick() ?? current)}
    onerror={() => url && (load = 'error')}
  ></audio>

  {#if load === 'not-found'}
    <p class="notice" role="alert" data-testid="player-error">{t('player.error.notFound')}</p>
  {:else if load === 'error'}
    <p class="notice" role="alert" data-testid="player-error">{t('player.error.play')}</p>
  {:else if load === 'loading'}
    <p class="muted" role="status">{t('player.loading')}</p>
  {:else if load === 'empty'}
    <p class="muted" data-testid="player-empty">{t('player.empty')}</p>
  {/if}

  {#if load === 'ready'}
    <Waveform
      {t}
      {peaks}
      {duration}
      {current}
      {loop}
      {looping}
      disabled={duration <= 0}
      onSeek={seek}
    />

    <div class="row">
      <button
        type="button"
        class="primary"
        data-testid="player-play"
        aria-pressed={playing}
        onclick={toggle}>{playing ? t('player.pause') : t('player.play')}</button
      >
      <span class="time" data-testid="player-time"
        >{t('player.time', { current: formatTime(current), total: formatTime(duration) })}</span
      >
    </div>
    {#if playError}
      <p class="notice" role="alert" data-testid="player-play-error">{t('player.error.play')}</p>
    {/if}

    <div class="row">
      <label for={speedId}>{t('player.speed')}</label>
      <input
        id={speedId}
        type="range"
        min={SPEED_MIN}
        max={SPEED_MAX}
        step={SPEED_STEP}
        value={speed}
        data-testid="player-speed"
        oninput={(e) => setSpeed(Number(e.currentTarget.value))}
      />
      <output for={speedId} data-testid="player-speed-value"
        >{t('player.speedValue', { percent: Math.round(speed * 100) })}</output
      >
      {#if speed !== SPEED_DEFAULT}
        <button type="button" data-testid="player-speed-reset" onclick={() => setSpeed(1)}
          >{t('player.speedReset')}</button
        >
      {/if}
    </div>
    {#if !pitchKept}
      <p class="muted" data-testid="player-pitch-note">{t('player.pitchUnknown')}</p>
    {/if}

    <div class="row" role="group" aria-label={t('player.loop.label')}>
      <button type="button" data-testid="player-set-a" onclick={() => (pointA = current)}
        >{t('player.loop.setA')}</button
      >
      <button type="button" data-testid="player-set-b" onclick={() => (pointB = current)}
        >{t('player.loop.setB')}</button
      >
      <button
        type="button"
        data-testid="player-loop"
        aria-pressed={looping}
        disabled={!loop}
        onclick={toggleLoop}>{t('player.loop.toggle')}</button
      >
      <button
        type="button"
        data-testid="player-loop-clear"
        disabled={pointA === undefined && pointB === undefined}
        onclick={clearLoop}>{t('player.loop.clear')}</button
      >
    </div>
    <p class="muted" data-testid="player-loop-points">
      {t('player.loop.points', {
        a: pointA === undefined ? '–' : formatTime(pointA, true),
        b: pointB === undefined ? '–' : formatTime(pointB, true),
      })}
    </p>

    {#if onSaved && storage && decoder}
      <div class="row">
        <button
          type="button"
          data-testid="player-save-loop"
          disabled={!loop || save === 'saving'}
          onclick={saveLoop}>{t('player.save')}</button
        >
        {#if save === 'saved'}
          <span role="status" data-testid="player-saved">{t('player.saved')}</span>
        {:else if save === 'file'}
          <span class="notice" role="alert" data-testid="player-save-error"
            >{t('player.error.fileLimit')}</span
          >
        {:else if save === 'error'}
          <span class="notice" role="alert" data-testid="player-save-error"
            >{t('player.error.save')}</span
          >
        {/if}
      </div>
      {#if save === 'space'}
        <SpaceBlocked {t} {onCleanup} />
      {/if}
    {/if}
  {/if}
</section>

<style>
  .player {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    color: var(--shell-text);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  p {
    margin: 0;
  }
  .muted {
    color: var(--shell-muted);
  }
  .notice {
    font-weight: 600;
  }
  .time {
    font-variant-numeric: tabular-nums;
  }
  input[type='range'] {
    flex: 1 1 8rem;
    min-width: 0;
  }
  output {
    min-width: 3.5rem;
    font-variant-numeric: tabular-nums;
  }
  button {
    min-height: 2.5rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.75rem;
    cursor: pointer;
  }
  button.primary {
    min-width: 5rem;
    font-weight: 600;
  }
  button[aria-pressed='true'] {
    border-color: var(--shell-accent);
    box-shadow: inset 0 0 0 1px var(--shell-accent);
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
</style>

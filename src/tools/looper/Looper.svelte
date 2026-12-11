<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolHandoff, ToolProps } from '../../core/tools';
  import type { Decoder, PlayerSource } from '../../core/player';
  import { MB, isDataError, type DataId } from '../../core/storage';
  import { Feature } from '../../ui/features';
  import { Player } from '../../ui/player';
  import { SpaceBlocked } from '../../ui/cleanup';
  import { ACTIONS, MessageAction } from '../../ui/settings';
  import {
    addTrack,
    deleteTrack,
    importTrack,
    isImportable,
    listTracks,
    nameFromFile,
    trackForData,
    type Track,
  } from './tracks';

  interface Props extends ToolProps {
    /** Browser parts, replaced in tests. */
    env?: {
      decoder?: Decoder;
      now?: () => number;
    };
  }
  let { ctx, env = {} }: Props = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, audio, storage, features, toolId } = ctx;
  // svelte-ignore state_referenced_locally
  const decoder = env.decoder;
  // svelte-ignore state_referenced_locally
  const now = env.now ?? (() => Date.now());
  const inputId = $props.id();

  type Notice =
    | { kind: 'imported' | 'existing' | 'opened'; name: string }
    | { kind: 'fileLimit'; size: string }
    | { kind: 'unsupported' | 'importError' | 'deleted' | 'openError' };
  let notice = $state<Notice | undefined>();
  /** The data space limit refused an import: offer the cleanup helper (D12). */
  let spaceBlocked = $state(false);
  let importing = $state(false);

  let tracks = $state<Track[]>([]);
  let tracksError = $state(false);
  let selectedId = $state<string | undefined>();
  /** Without storage a picked file plays as is, and is not kept. */
  let unstored = $state<File | undefined>();
  let speed = $state(1);
  let confirmDelete = $state(false);

  const selected = $derived(tracks.find((track) => track.id === selectedId));
  const selectedAudio = $derived(selected?.dataRefs.audio);
  const source: PlayerSource | undefined = $derived(
    selectedAudio
      ? { kind: 'data', id: selectedAudio }
      : unstored
        ? { kind: 'file', file: unstored }
        : undefined,
  );

  // A new selection closes the remove confirmation.
  $effect(() => {
    void selectedId;
    confirmDelete = false;
  });

  const dateFormat = $derived.by(() => {
    try {
      return new Intl.DateTimeFormat(ctx.language, { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    }
  });
  const trackName = (track: Track) => track.name || t('looper.track.untitled');

  async function refresh() {
    if (!storage) return;
    try {
      tracks = await listTracks(storage);
      tracksError = false;
    } catch {
      tracksError = true;
    }
  }

  async function importFile(file: File) {
    if (importing) return;
    notice = undefined;
    spaceBlocked = false;
    if (!isImportable(file)) {
      notice = { kind: 'unsupported' };
      return;
    }
    if (!storage) {
      unstored = file;
      return;
    }
    importing = true;
    const name = nameFromFile(file.name) || t('looper.track.untitled');
    try {
      const result = await importTrack(storage, file, { name, createdAt: now() });
      await refresh();
      selectedId = result.track.id;
      notice = result.existing
        ? { kind: 'existing', name: trackName(result.track) }
        : { kind: 'imported', name };
    } catch (e) {
      if (isDataError(e, 'file-limit')) {
        notice = { kind: 'fileLimit', size: (storage.dataLimits().maxFileBytes / MB).toFixed(1) };
      } else if (isDataError(e, 'space-limit')) spaceBlocked = true;
      else notice = { kind: 'importError' };
    }
    importing = false;
  }

  function onPick(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    // Cleared, so picking the same file again imports it again (and finds it in the list).
    input.value = '';
    if (file) void importFile(file);
  }

  /** "Open in looper" (e.g. from a recorder take): a track points to the same data (D9). */
  async function receive(handoff: ToolHandoff) {
    if (!storage || handoff.kind !== 'data') return;
    notice = undefined;
    try {
      const result = await trackForData(storage, handoff.id, {
        name: handoff.name || t('looper.track.untitled'),
        createdAt: now(),
        ...(handoff.mimeType ? { mimeType: handoff.mimeType } : {}),
      });
      await refresh();
      selectedId = result.track.id;
      notice = { kind: result.existing ? 'existing' : 'opened', name: trackName(result.track) };
    } catch {
      notice = { kind: 'openError' };
    }
  }

  /** The Player stored the A–B loop as NEW data: a new track points to it (D9). */
  async function onLoopSaved(id: DataId) {
    if (!storage) return;
    const from = selected;
    const track = await addTrack(storage, id, {
      name: t('looper.track.loopName', { name: from ? trackName(from) : '' }),
      createdAt: now(),
      mimeType: 'audio/wav',
      ...(from ? { fromTrackId: from.id } : {}),
    });
    await storage.finalId(id).catch(() => undefined);
    await refresh();
    selectedId = track.id;
  }

  async function removeSelected() {
    if (!storage || !selected) return;
    await deleteTrack(storage, selected.id);
    selectedId = undefined;
    confirmDelete = false;
    notice = { kind: 'deleted' };
    await refresh();
  }

  onMount(() => {
    let live = true;
    let off: (() => void) | undefined;
    void refresh().then(() => {
      if (live) off = ctx.onHandoff?.((h) => void receive(h));
    });
    return () => {
      live = false;
      off?.();
    };
  });

  const noticeText = $derived.by(() => {
    const n = notice;
    if (!n) return '';
    if ('name' in n) return t(`looper.notice.${n.kind}`, { name: n.name });
    if ('size' in n) return t('looper.notice.fileLimit', { size: n.size });
    return t(`looper.notice.${n.kind}`);
  });
</script>

<!--
  Looper (T24, SPEC §9): practise along with a track. Import an audio or video file (its audio is
  used), a simple track list, and the shared Player (A–B loop, slow down with pitch kept).
  Tracks point to their audio by id (SPEC §13 D9).
-->
<section class="looper" data-testid="looper">
  <div class="import">
    <input
      id={inputId}
      class="file"
      type="file"
      accept="audio/*,video/*"
      disabled={importing}
      data-testid="looper-import-input"
      onchange={onPick}
    />
    <label for={inputId} class="pick" class:disabled={importing} data-testid="looper-import"
      >{importing ? t('looper.importing') : t('looper.import')}</label
    >
    <p class="muted" data-testid="looper-import-hint">
      {storage
        ? t('looper.import.hint', { size: (storage.dataLimits().maxFileBytes / MB).toFixed(1) })
        : t('looper.noStorage')}
    </p>
  </div>

  {#if notice}
    <p
      class="notice"
      role={notice.kind === 'imported' ||
      notice.kind === 'existing' ||
      notice.kind === 'opened' ||
      notice.kind === 'deleted'
        ? 'status'
        : 'alert'}
      data-testid="looper-notice"
      data-kind={notice.kind}
    >
      {noticeText}
    </p>
    {#if notice.kind === 'fileLimit'}
      <MessageAction {t} action={ACTIONS.fileLimit} testid="looper-notice-action" />
    {:else if notice.kind === 'deleted'}
      <MessageAction {t} action={ACTIONS.cleanup} testid="looper-notice-action" />
    {/if}
  {/if}
  {#if spaceBlocked}
    <SpaceBlocked {t} />
  {/if}

  {#if storage}
    <Feature {features} id="tracks">
      <h2 class="heading">{t('looper.tracks.title')}</h2>
      {#if tracksError}
        <p class="muted" role="alert">{t('looper.tracks.error')}</p>
      {:else if tracks.length === 0}
        <p class="muted" data-testid="looper-tracks-empty">{t('looper.tracks.empty')}</p>
      {:else}
        <ul class="tracks" data-testid="looper-tracks">
          {#each tracks as track (track.id)}
            <li>
              <button
                type="button"
                class="track"
                aria-pressed={track.id === selectedId}
                aria-label={t('looper.track.select', { name: trackName(track) })}
                data-testid="looper-track"
                data-track-id={track.id}
                onclick={() => (selectedId = track.id)}
              >
                <span class="track-name" data-testid="looper-track-name">{trackName(track)}</span>
                <span class="track-meta" data-testid="looper-track-date"
                  >{track.createdAt > 0 ? dateFormat.format(track.createdAt) : ''}</span
                >
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </Feature>
  {/if}

  {#if source}
    {#if selected}
      <h2 class="heading" data-testid="looper-current">{trackName(selected)}</h2>
    {/if}
    <Player
      {t}
      {source}
      {storage}
      {audio}
      owner={toolId}
      {...decoder ? { decoder } : {}}
      bind:speed
      {...storage && selected ? { onSaved: (id: DataId) => void onLoopSaved(id) } : {}}
    />

    {#if selected}
      {#if !confirmDelete}
        <div class="row">
          <button type="button" data-testid="looper-delete" onclick={() => (confirmDelete = true)}
            >{t('looper.track.delete')}</button
          >
        </div>
      {:else}
        <div class="confirm" role="alertdialog" aria-label={t('looper.track.delete')}>
          <p>{t('looper.track.confirmDelete', { name: trackName(selected) })}</p>
          <MessageAction {t} action={ACTIONS.cleanup} testid="looper-delete-cleanup" />
          <div class="row">
            <button
              type="button"
              data-testid="looper-delete-yes"
              onclick={() => void removeSelected()}>{t('looper.track.confirmYes')}</button
            >
            <button
              type="button"
              data-testid="looper-delete-no"
              onclick={() => (confirmDelete = false)}>{t('looper.track.confirmNo')}</button
            >
          </div>
        </div>
      {/if}
    {/if}
  {/if}
</section>

<style>
  .looper {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
    max-width: 36rem;
    margin: 0 auto;
    color: var(--shell-text);
  }
  p {
    margin: 0;
  }
  .heading {
    margin: 0.5rem 0 0;
    font-size: 1rem;
  }
  .muted {
    color: var(--shell-muted);
  }
  .notice {
    font-weight: 600;
  }
  .import {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5rem;
    text-align: center;
  }
  /* The file input stays in the page (keyboard, tests) but is drawn as the label button. */
  .file {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    overflow: hidden;
  }
  .pick {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.75rem;
    min-width: 10rem;
    padding: 0.5rem 1.5rem;
    font-size: 1.125rem;
    color: var(--shell-bg);
    background: var(--shell-accent);
    border-radius: 999px;
    cursor: pointer;
  }
  .pick.disabled {
    opacity: 0.5;
    cursor: default;
  }
  .file:focus-visible + .pick {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .confirm {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.5rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.75rem;
    background: var(--shell-surface);
  }
  .tracks {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .track {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.15rem;
    width: 100%;
    padding: 0.5rem 0.75rem;
    text-align: start;
  }
  .track-name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .track-meta {
    font-size: 0.875rem;
    color: var(--shell-muted);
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
  button[aria-pressed='true'] {
    border-color: var(--shell-accent);
    box-shadow: inset 0 0 0 1px var(--shell-accent);
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
</style>

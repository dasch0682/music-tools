<script lang="ts">
  import { onMount } from 'svelte';
  import type { ToolProps } from '../../core/tools';
  import { formatTime, type Decoder, type PlayerSource } from '../../core/player';
  import { MB, isDataError, type DataSpace } from '../../core/storage';
  import { Feature, More } from '../../ui/features';
  import { Player } from '../../ui/player';
  import { StorageBar } from '../../ui/cleanup';
  import { ACTIONS, MessageAction, type MessageActionDef } from '../../ui/settings';
  import { browserCaptureEnv, startCapture, type Capture, type CaptureEnv } from './capture';
  import { RECORDING_BITRATE, chooseFormat } from './format';
  import {
    minStartBytes,
    minutesFor,
    recordingCap,
    type CapReason,
  } from './limits';
  import { browserShareEnv, canShareFile, shareFile, type ShareEnv } from './share';
  import {
    addTake,
    deleteTake,
    exportFileName,
    listTakes,
    saveRecording,
    updateTake,
    type Take,
  } from './takes';

  interface Props extends ToolProps {
    /** Browser parts, replaced in tests. `null` capture = no `MediaRecorder` in this browser. */
    env?: {
      capture?: CaptureEnv | null;
      share?: ShareEnv;
      decoder?: Decoder;
      now?: () => number;
    };
  }
  let { ctx, env = {} }: Props = $props();
  // The shell re-creates the tool for every tab, so its context does not change.
  // svelte-ignore state_referenced_locally
  const { t, audio, storage, features, toolId } = ctx;
  // svelte-ignore state_referenced_locally
  const captureEnv = env.capture === undefined ? browserCaptureEnv() : (env.capture ?? undefined);
  // svelte-ignore state_referenced_locally
  const shareEnv = env.share ?? browserShareEnv();
  // svelte-ignore state_referenced_locally
  const decoder = env.decoder;
  // svelte-ignore state_referenced_locally
  const now = env.now ?? (() => Date.now());
  const formatLabel = captureEnv
    ? chooseFormat((type) => captureEnv.isTypeSupported(type)).mimeType
    : '';

  type Status =
    | 'idle'
    | 'starting'
    | 'recording'
    | 'saving'
    | 'unavailable'
    | 'noStorage'
    | 'denied'
    | 'micUnavailable'
    | 'error';
  let status = $state<Status>(storage ? 'idle' : 'noStorage');
  let elapsedMs = $state(0);
  let recordedBytes = $state(0);

  type Notice =
    | { kind: 'saved' | 'autoStopFile' | 'autoStopSpace'; name: string }
    | { kind: 'empty' | 'fileLimit' | 'spaceLimit' | 'saveError' | 'deleted' | 'exportError' };
  let notice = $state<Notice | undefined>();
  /** A recording the store refused: kept in memory only, so it can still be downloaded. */
  let unsaved = $state<{ blob: Blob; name: string } | undefined>();

  let takes = $state<Take[]>([]);
  let takesError = $state(false);
  let selectedId = $state<string | undefined>();
  let space = $state<DataSpace | undefined>();
  /** At the data space limit: recording is blocked, the cleanup helper is offered (D12). */
  let blocked = $state(false);
  let speed = $state(1);

  const selected = $derived(takes.find((take) => take.id === selectedId));
  const selectedAudio = $derived(selected?.dataRefs.audio);
  const source: PlayerSource | undefined = $derived(
    selectedAudio ? { kind: 'data', id: selectedAudio } : undefined,
  );
  let draftName = $state('');
  let draftNote = $state('');
  let editSaved = $state(false);
  let confirmDelete = $state(false);
  let canShare = $state(false);

  // The draft follows the selected take (not every refresh of it).
  let draftFor: string | undefined;
  $effect(() => {
    const take = selected;
    if (take?.id === draftFor) return;
    draftFor = take?.id;
    draftName = take?.name ?? '';
    draftNote = take?.note ?? '';
    editSaved = false;
    confirmDelete = false;
    canShare = take ? canShareFile(shareEnv, new File([], 'x', { type: take.mimeType ?? '' })) : false;
  });

  const bitrateKbps = RECORDING_BITRATE / 1000;
  const mb = (bytes: number) => (bytes / MB).toFixed(1);
  const dateFormat = $derived.by(() => {
    try {
      return new Intl.DateTimeFormat(ctx.language, { dateStyle: 'medium', timeStyle: 'short' });
    } catch {
      return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
    }
  });
  const takeName = (take: Take) => take.name || t('recorder.take.untitled');

  async function refresh() {
    if (!storage) return;
    try {
      takes = await listTakes(storage);
      takesError = false;
    } catch {
      takesError = true;
    }
    await refreshSpace();
  }

  async function refreshSpace() {
    if (!storage) return;
    try {
      space = await storage.dataSpace();
      blocked =
        space.status === 'full' || space.limitRoomBytes < minStartBytes(RECORDING_BITRATE);
    } catch {
      space = undefined;
    }
  }

  // Recording ---------------------------------------------------------------------------------
  let capture: Capture | undefined;
  let capReason: CapReason = 'file';
  let timer: ReturnType<typeof setInterval> | undefined;

  async function startRecording() {
    if (status === 'starting' || status === 'recording' || status === 'saving') return;
    notice = undefined;
    if (!storage) {
      status = 'noStorage';
      return;
    }
    if (!captureEnv || !audio) {
      status = 'unavailable';
      return;
    }
    status = 'starting';
    // At the limit nothing is recorded: block and offer the cleanup helper (D12).
    try {
      await storage.checkRoom(minStartBytes(RECORDING_BITRATE));
    } catch (e) {
      status = 'idle';
      if (isDataError(e, 'space-limit')) blocked = true;
      else status = 'error';
      await refreshSpace();
      return;
    }
    blocked = false;
    const current = await storage.dataSpace();
    space = current;
    const cap = recordingCap(current.limits.maxFileBytes, current.roomLeftBytes);
    capReason = cap.reason;
    const mic = await audio.requestMic({ processing: false });
    if (!mic.ok) {
      status = mic.reason === 'denied' ? 'denied' : mic.reason === 'unavailable' ? 'micUnavailable' : 'error';
      return;
    }
    try {
      recordedBytes = 0;
      elapsedMs = 0;
      capture = startCapture(captureEnv, mic.stream, {
        capBytes: cap.bytes,
        onProgress: (bytes) => (recordedBytes = bytes),
        onAutoStop: () => void finishRecording(),
      });
    } catch {
      audio.releaseMic();
      status = 'error';
      return;
    }
    status = 'recording';
    // Visual only (the elapsed time on screen).
    timer = setInterval(() => (elapsedMs = capture?.elapsedMs() ?? elapsedMs), 200);
  }

  async function finishRecording() {
    const c = capture;
    if (!c) return;
    capture = undefined;
    if (timer) clearInterval(timer);
    timer = undefined;
    status = 'saving';
    const result = await c.stop();
    audio?.releaseMic();
    elapsedMs = result.durationSeconds * 1000;
    if (!storage) return;
    if (result.blob.size === 0) {
      notice = { kind: 'empty' };
      status = 'idle';
      return;
    }
    const name = t('recorder.take.defaultName', { number: takes.length + 1 });
    try {
      const take = await saveRecording(storage, result.blob, {
        name,
        createdAt: now(),
        durationSeconds: result.durationSeconds,
      });
      // Wait for the content id (D13), so the Player does not reload under the user later.
      await storage.finalId(take.dataRefs.audio).catch(() => undefined);
      notice = result.autoStopped
        ? { kind: capReason === 'space' ? 'autoStopSpace' : 'autoStopFile', name }
        : { kind: 'saved', name };
      await refresh();
      selectedId = take.id;
    } catch (e) {
      unsaved = { blob: result.blob, name };
      if (isDataError(e, 'file-limit')) notice = { kind: 'fileLimit' };
      else if (isDataError(e, 'space-limit')) {
        notice = { kind: 'spaceLimit' };
        blocked = true;
      } else notice = { kind: 'saveError' };
      await refreshSpace();
    }
    status = 'idle';
  }

  function toggle() {
    if (status === 'recording') void finishRecording();
    else void startRecording();
  }

  // Takes -------------------------------------------------------------------------------------
  async function saveEdits() {
    if (!storage || !selected) return;
    const updated = await updateTake(storage, selected.id, { name: draftName, note: draftNote });
    if (updated) {
      editSaved = true;
      await refresh();
    }
  }

  async function removeSelected() {
    if (!storage || !selected) return;
    const id = selected.id;
    await deleteTake(storage, id);
    selectedId = undefined;
    confirmDelete = false;
    notice = { kind: 'deleted' };
    await refresh();
  }

  /** The Player stored an edit (A–B clip) as NEW data: a new take points to it (D9). */
  async function onClipSaved(id: string) {
    if (!storage) return;
    const from = selected;
    const take = await addTake(storage, id, {
      name: t('recorder.take.clipName', { name: from ? takeName(from) : '' }),
      createdAt: now(),
      mimeType: 'audio/wav',
      ...(from ? { fromTakeId: from.id } : {}),
    });
    await storage.finalId(id).catch(() => undefined);
    await refresh();
    selectedId = take.id;
  }

  async function fileOf(take: Take): Promise<File | undefined> {
    const found = await storage?.getData(take.dataRefs.audio);
    if (!found) return undefined;
    const type = found.info.mimeType || take.mimeType || found.blob.type;
    return new File([found.blob], exportFileName(takeName(take), type), { type });
  }

  async function exportSelected(mode: 'download' | 'share') {
    if (!selected) return;
    try {
      const file = await fileOf(selected);
      if (!file) throw new Error('missing');
      if (mode === 'share') await shareFile(shareEnv, file, takeName(selected));
      else shareEnv.download(file);
    } catch {
      notice = { kind: 'exportError' };
    }
  }

  function downloadUnsaved() {
    if (!unsaved) return;
    const type = unsaved.blob.type;
    shareEnv.download(new File([unsaved.blob], exportFileName(unsaved.name, type), { type }));
  }

  // svelte-ignore state_referenced_locally
  const canLooper = ctx.canOpen?.('looper') ?? false;
  function openInLooper() {
    if (!selected) return;
    ctx.openIn?.('looper', {
      kind: 'data',
      id: selected.dataRefs.audio,
      name: takeName(selected),
      ...(selected.mimeType ? { mimeType: selected.mimeType } : {}),
    });
  }

  onMount(() => {
    void refresh();
    const offAction = ctx.onAction((id) => {
      if (id === 'toggle') toggle();
    });
    // Leaving the tab stops the recording and saves what was recorded.
    const offStop = audio?.onStop(toolId, () => void finishRecording());
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshSpace();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      offAction();
      offStop?.();
      document.removeEventListener('visibilitychange', onVisible);
      void finishRecording();
    };
  });

  const busy = $derived(status === 'starting' || status === 'saving');
  const statusText = $derived.by(() => {
    switch (status) {
      case 'recording':
        return t('recorder.status.recording', {
          time: formatTime(elapsedMs / 1000),
          size: mb(recordedBytes),
        });
      case 'starting':
      case 'saving':
      case 'idle':
        return t(`recorder.status.${status}`);
      default:
        return t(`recorder.error.${status}`);
    }
  });
  /** Where a notice leads (T44): the limit that stopped the recording, or the cleanup helper. */
  const NOTICE_ACTIONS: Partial<Record<Notice['kind'], MessageActionDef>> = {
    autoStopSpace: ACTIONS.dataLimit,
    autoStopFile: ACTIONS.fileLimit,
    fileLimit: ACTIONS.fileLimit,
    deleted: ACTIONS.cleanup,
    spaceLimit: ACTIONS.cleanup,
  };
  const noticeAction = $derived(notice ? NOTICE_ACTIONS[notice.kind] : undefined);
  const noticeText = $derived.by(() => {
    const n = notice;
    if (!n) return '';
    if ('name' in n) {
      return t(`recorder.notice.${n.kind}`, {
        name: n.name,
        size: space ? mb(space.limits.maxFileBytes) : '',
      });
    }
    return n.kind === 'exportError' ? t('recorder.export.error') : t(`recorder.notice.${n.kind}`);
  });
</script>

<!--
  Recorder (T23, SPEC §9): record yourself, saved takes (name, date, note), the shared Player for
  listening back (waveform, seek, speed with pitch kept), export/share, open in looper, storage
  meter. Takes point to their audio by id (SPEC §13 D9).
-->
<section class="recorder" data-testid="recorder">
  <p class="status" data-testid="recorder-status" aria-live="polite">{statusText}</p>

  <button
    type="button"
    class="toggle"
    aria-pressed={status === 'recording'}
    disabled={busy || status === 'noStorage'}
    data-testid="recorder-toggle"
    onclick={toggle}
  >
    {status === 'recording' ? t('recorder.stop') : t('recorder.record')}
  </button>

  {#if blocked}
    <div class="blocked" role="alert" data-testid="recorder-blocked">
      <p>{t('recorder.blocked')}</p>
      <MessageAction {t} action={ACTIONS.cleanup} testid="recorder-cleanup" />
      <MessageAction {t} action={ACTIONS.dataLimit} testid="recorder-blocked-limit" />
    </div>
  {/if}

  {#if notice}
    <p
      class="notice"
      role={notice.kind === 'saved' || notice.kind === 'deleted' ? 'status' : 'alert'}
      data-testid="recorder-notice"
      data-kind={notice.kind}
    >
      {noticeText}
    </p>
    {#if noticeAction}
      <MessageAction {t} action={noticeAction} testid="recorder-notice-action" />
    {/if}
  {/if}
  {#if unsaved}
    <div class="row">
      <button type="button" data-testid="recorder-unsaved-download" onclick={downloadUnsaved}
        >{t('recorder.unsaved.download')}</button
      >
      <button type="button" data-testid="recorder-unsaved-discard" onclick={() => (unsaved = undefined)}
        >{t('recorder.unsaved.discard')}</button
      >
    </div>
  {/if}

  {#if storage}
    <Feature {features} id="takes">
      <h2 class="heading">{t('recorder.takes.title')}</h2>
      {#if takesError}
        <p class="muted" role="alert">{t('recorder.takes.error')}</p>
      {:else if takes.length === 0}
        <p class="muted" data-testid="recorder-takes-empty">{t('recorder.takes.empty')}</p>
      {:else}
        <ul class="takes" data-testid="recorder-takes">
          {#each takes as take (take.id)}
            <li>
              <button
                type="button"
                class="take"
                aria-pressed={take.id === selectedId}
                aria-label={t('recorder.take.select', { name: takeName(take) })}
                data-testid="recorder-take"
                data-take-id={take.id}
                onclick={() => (selectedId = take.id)}
              >
                <span class="take-name" data-testid="recorder-take-name">{takeName(take)}</span>
                <span class="take-meta">
                  <span data-testid="recorder-take-date"
                    >{take.createdAt > 0 ? dateFormat.format(take.createdAt) : ''}</span
                  >
                  {#if take.durationSeconds !== undefined}
                    <span data-testid="recorder-take-duration"
                      >{formatTime(take.durationSeconds)}</span
                    >
                  {/if}
                </span>
                {#if take.note}
                  <span class="take-note" data-testid="recorder-take-note">{take.note}</span>
                {/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </Feature>

    {#if selected}
      <Player
        {t}
        {source}
        {storage}
        {audio}
        owner={toolId}
        {...decoder ? { decoder } : {}}
        bind:speed
        onSaved={(id) => void onClipSaved(id)}
      />

      <div class="edit" data-testid="recorder-edit">
        <label>
          <span>{t('recorder.take.name')}</span>
          <input
            type="text"
            value={draftName}
            maxlength="120"
            data-testid="recorder-edit-name"
            oninput={(e) => ((draftName = e.currentTarget.value), (editSaved = false))}
          />
        </label>
        <label>
          <span>{t('recorder.take.note')}</span>
          <textarea
            rows="2"
            value={draftNote}
            maxlength="2000"
            data-testid="recorder-edit-note"
            oninput={(e) => ((draftNote = e.currentTarget.value), (editSaved = false))}
          ></textarea>
        </label>
        <div class="row">
          <button type="button" data-testid="recorder-edit-save" onclick={() => void saveEdits()}
            >{t('recorder.take.save')}</button
          >
          {#if editSaved}
            <span role="status" data-testid="recorder-edit-saved">{t('recorder.take.saved')}</span>
          {/if}
        </div>
      </div>

      <div class="row">
        <Feature {features} id="export">
          <button
            type="button"
            data-testid="recorder-download"
            onclick={() => void exportSelected('download')}>{t('recorder.export.download')}</button
          >
          {#if canShare}
            <button
              type="button"
              data-testid="recorder-share"
              onclick={() => void exportSelected('share')}>{t('recorder.export.share')}</button
            >
          {/if}
        </Feature>
        {#if canLooper}
          <Feature {features} id="looper">
            <button type="button" data-testid="recorder-open-looper" onclick={openInLooper}
              >{t('recorder.looper.open')}</button
            >
          </Feature>
        {/if}
        {#if !confirmDelete}
          <button type="button" data-testid="recorder-delete" onclick={() => (confirmDelete = true)}
            >{t('recorder.take.delete')}</button
          >
        {/if}
      </div>
      {#if confirmDelete}
        <div class="confirm" role="alertdialog" aria-label={t('recorder.take.delete')}>
          <p>{t('recorder.take.confirmDelete', { name: takeName(selected) })}</p>
          <MessageAction {t} action={ACTIONS.cleanup} testid="recorder-delete-cleanup" />
          <div class="row">
            <button
              type="button"
              data-testid="recorder-delete-yes"
              onclick={() => void removeSelected()}>{t('recorder.take.confirmYes')}</button
            >
            <button
              type="button"
              data-testid="recorder-delete-no"
              onclick={() => (confirmDelete = false)}>{t('recorder.take.confirmNo')}</button
            >
          </div>
        </div>
      {/if}
    {/if}

    <More {features} {t}>
      <Feature {features} id="meter">
        <div class="meter" data-testid="recorder-meter">
          <h2 class="heading">{t('recorder.meter.title')}</h2>
          {#if space}
            <StorageBar {space} {t} compact />
            {#if space.status === 'warn'}
              <p class="notice" data-testid="recorder-meter-warn">{t('recorder.meter.warn')}</p>
            {/if}
            <p class="muted" data-testid="recorder-meter-file">
              {t('recorder.meter.perFile', {
                size: mb(space.limits.maxFileBytes),
                minutes: minutesFor(space.limits.maxFileBytes, RECORDING_BITRATE),
                kbps: bitrateKbps,
              })}
            </p>
          {/if}
          <p class="muted" data-testid="recorder-format">
            {t('recorder.format', { format: formatLabel || t('recorder.format.default') })}
          </p>
        </div>
      </Feature>
    </More>
  {/if}
</section>

<style>
  .recorder {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 0.75rem;
    max-width: 36rem;
    margin: 0 auto;
    color: var(--shell-text);
  }
  .status {
    margin: 0;
    min-height: 1.5em;
    text-align: center;
    color: var(--shell-muted);
    font-variant-numeric: tabular-nums;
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
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .blocked,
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
  .blocked p {
    font-weight: 600;
  }
  .takes {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .take {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.15rem;
    width: 100%;
    padding: 0.5rem 0.75rem;
    text-align: start;
  }
  .take-name {
    font-weight: 600;
  }
  .take-meta {
    display: flex;
    gap: 0.75rem;
    font-size: 0.875rem;
    color: var(--shell-muted);
    font-variant-numeric: tabular-nums;
  }
  .take-note {
    font-size: 0.875rem;
    overflow-wrap: anywhere;
  }
  .edit {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .edit label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  input,
  textarea {
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.4rem 0.5rem;
    min-height: 2.5rem;
  }
  .meter {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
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
  .toggle {
    align-self: center;
    min-height: 2.75rem;
    min-width: 10rem;
    padding: 0.5rem 1.5rem;
    font-size: 1.125rem;
    color: var(--shell-bg);
    background: var(--shell-accent);
    border: none;
    border-radius: 999px;
  }
  .toggle[aria-pressed='true'] {
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 2px solid var(--shell-accent);
    box-shadow: none;
  }
  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
</style>

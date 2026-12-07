<script lang="ts">
  import type { Translate } from '../../core/i18n';
  import {
    FEEDBACK_CATEGORIES,
    FEEDBACK_FILE_TYPE,
    MAX_FEEDBACK_LINK_LENGTH,
    MAX_SCREENSHOT_BYTES,
    SCREENSHOT_TYPES,
    buildFeedbackFile,
    checkScreenshot,
    feedbackFileName,
    feedbackFileText,
    feedbackPreview,
    offerLink,
    readScreenshot,
    type FeedbackCategory,
    type FeedbackContext,
    type FeedbackDraft,
    type FeedbackScreenshot,
    type FeedbackSnapshot,
  } from '../../core/feedback';

  interface Props {
    t: Translate;
    /** Captured from the screen the user came from when the form was opened. */
    context: FeedbackContext;
    /** Current settings payload (no data); omitted when settings are not available. */
    snapshot?: FeedbackSnapshot | undefined;
    onClose: () => void;
    /** Opens the GitHub page (default: a new tab with `noopener`). */
    openLink?: ((url: string) => void) | undefined;
    /** Hands the feedback file to the user (default: browser download). */
    saveFile?: ((file: Blob, name: string) => void) | undefined;
  }
  let { t, context, snapshot, onClose, openLink, saveFile }: Props = $props();

  function open(url: string) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
  function download(file: Blob, name: string) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  // Everything here lives in memory only: nothing is stored, nothing is sent from the app.
  let category: FeedbackCategory = $state('bug');
  let text = $state('');
  // svelte-ignore state_referenced_locally
  let withSnapshot = $state(snapshot !== undefined);
  let screenshot: FeedbackScreenshot | undefined = $state.raw();
  let screenshotError = $state('');
  let done = $state('');

  const draft: FeedbackDraft = $derived({
    category,
    text,
    context,
    snapshot: withSnapshot ? snapshot : undefined,
    screenshot,
  });
  const preview = $derived(feedbackPreview(draft));
  const offer = $derived(offerLink(draft));
  const hasText = $derived(text.trim() !== '');

  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    screenshotError = '';
    done = '';
    if (!file) return;
    const check = checkScreenshot(file);
    if (!check.ok) {
      screenshot = undefined;
      input.value = '';
      screenshotError = t(
        check.reason === 'type'
          ? 'core.feedback.screenshot.error.type'
          : 'core.feedback.screenshot.error.size',
        { max: MAX_SCREENSHOT_BYTES / 1_048_576 },
      );
      return;
    }
    try {
      screenshot = await readScreenshot(file);
    } catch {
      screenshot = undefined;
      screenshotError = t('core.feedback.screenshot.error.read');
    }
  }
  function removeScreenshot() {
    screenshot = undefined;
    screenshotError = '';
    done = '';
    if (fileInput) fileInput.value = '';
  }
  let fileInput: HTMLInputElement | undefined = $state();

  function sendLink() {
    if (!hasText || !offer.offered) return;
    (openLink ?? open)(offer.url);
    done = t('core.feedback.output.linkDone');
  }
  function sendFile() {
    if (!hasText) return;
    const body = feedbackFileText(buildFeedbackFile(draft));
    const name = feedbackFileName();
    (saveFile ?? download)(new Blob([body], { type: FEEDBACK_FILE_TYPE }), name);
    done = t('core.feedback.output.fileDone', { name });
  }

  let dialog: HTMLElement | undefined = $state();
  $effect(() => {
    dialog?.focus();
  });
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="feedback-title"
    tabindex="-1"
    data-testid="feedback-dialog"
    bind:this={dialog}
    onkeydown={(e) => e.key === 'Escape' && onClose()}
  >
    <h2 id="feedback-title">{t('core.feedback.title')}</h2>
    <p class="hint" data-testid="feedback-intro">{t('core.feedback.intro')}</p>

    <label class="field">
      <span>{t('core.feedback.category.label')}</span>
      <select data-testid="feedback-category" bind:value={category}>
        {#each FEEDBACK_CATEGORIES as c (c)}
          <option value={c}>{t(`core.feedback.category.${c}`)}</option>
        {/each}
      </select>
    </label>

    <label class="field">
      <span>{t('core.feedback.text.label')}</span>
      <textarea data-testid="feedback-text" rows="4" required bind:value={text}></textarea>
    </label>
    {#if !hasText}
      <p class="hint" data-testid="feedback-required">{t('core.feedback.text.required')}</p>
    {/if}

    {#if snapshot}
      <label class="check">
        <input type="checkbox" data-testid="feedback-snapshot" bind:checked={withSnapshot} />
        <span>{t('core.feedback.snapshot.label')}</span>
      </label>
      <p class="hint">{t('core.feedback.snapshot.hint')}</p>
    {/if}

    <div class="field">
      <label for="feedback-shot">{t('core.feedback.screenshot.label')}</label>
      <input
        id="feedback-shot"
        data-testid="feedback-screenshot"
        type="file"
        accept={SCREENSHOT_TYPES.join(',')}
        bind:this={fileInput}
        onchange={(e) => void onFile(e)}
      />
      <p class="hint">{t('core.feedback.screenshot.hint')}</p>
      {#if screenshotError}
        <p class="error" role="alert" data-testid="feedback-screenshot-error">
          {screenshotError}
        </p>
      {/if}
      {#if screenshot}
        <div class="thumb">
          <img
            data-testid="feedback-thumb"
            alt={t('core.feedback.screenshot.alt')}
            src={`data:${screenshot.type};base64,${screenshot.data}`}
          />
          <button type="button" data-testid="feedback-screenshot-remove" onclick={removeScreenshot}>
            {t('core.feedback.screenshot.remove')}
          </button>
        </div>
      {/if}
    </div>

    <section aria-labelledby="feedback-preview-title">
      <h3 id="feedback-preview-title">{t('core.feedback.preview.title')}</h3>
      <p class="hint">{t('core.feedback.preview.hint')}</p>
      <!-- Focusable so a keyboard user can scroll the preview. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <pre class="preview" data-testid="feedback-preview" tabindex="0">{preview}</pre>
    </section>

    <section aria-labelledby="feedback-output-title">
      <h3 id="feedback-output-title">{t('core.feedback.output.title')}</h3>
      <button
        type="button"
        data-testid="feedback-send-link"
        disabled={!hasText || !offer.offered}
        onclick={sendLink}
      >
        {t('core.feedback.output.link')}
      </button>
      {#if !offer.offered}
        <p class="hint" data-testid="feedback-link-why">
          {offer.reason === 'screenshot'
            ? t('core.feedback.output.linkScreenshot')
            : t('core.feedback.output.linkTooLong', {
                length: offer.length,
                max: MAX_FEEDBACK_LINK_LENGTH,
              })}
        </p>
      {/if}
      <button type="button" data-testid="feedback-send-file" disabled={!hasText} onclick={sendFile}>
        {t('core.feedback.output.file')}
      </button>
      <p class="hint">{t('core.feedback.output.fileHint')}</p>
      {#if done}
        <p role="status" data-testid="feedback-done">{done}</p>
      {/if}
    </section>

    <button type="button" data-testid="feedback-close" onclick={onClose}>
      {t('core.feedback.close')}
    </button>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 30;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    overflow-y: auto;
    background: color-mix(in srgb, var(--shell-text) 35%, transparent);
    padding: 1rem;
  }
  .dialog {
    width: 100%;
    max-width: 36rem;
    background: var(--shell-surface);
    color: var(--shell-text);
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .dialog:focus-visible {
    outline: 2px solid var(--shell-accent);
  }
  h2 {
    margin: 0;
    font-size: 1.15rem;
  }
  h3 {
    margin: 0;
    font-size: 1rem;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }
  .hint {
    margin: 0;
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
  .error {
    margin: 0;
    color: var(--shell-danger, var(--shell-text));
    font-weight: 600;
  }
  select,
  textarea,
  button {
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.4rem 0.6rem;
    max-width: 100%;
  }
  button {
    min-height: 2.5rem;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  select:focus-visible,
  textarea:focus-visible,
  button:focus-visible,
  input:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .thumb {
    display: flex;
    gap: 0.75rem;
    align-items: center;
  }
  .thumb img {
    max-width: 8rem;
    max-height: 8rem;
    border: 1px solid var(--shell-border);
    border-radius: 0.25rem;
  }
  .preview {
    margin: 0;
    width: 100%;
    box-sizing: border-box;
    max-height: 14rem;
    overflow: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: 0.8rem;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0.5rem;
  }
</style>

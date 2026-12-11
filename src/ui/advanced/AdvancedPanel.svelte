<script lang="ts">
  import { tick, type Snippet } from 'svelte';
  import type { ToolFeatures } from '../../core/tools';
  import type { Translate } from '../../core/i18n';

  /**
   * One tool's "Advanced settings" button and the panel it opens (T34, SPEC §13 D21): a bottom
   * sheet on narrow screens, a side panel from 900px (the app's width breakpoint, as the tab bar).
   * Each tool has its own panel and content. The content stays mounted while the panel is closed,
   * so what runs inside it (the Metronome's mini drone strip) keeps running.
   */
  interface Props {
    t: Translate;
    /** Name of the tool, part of the panel's accessible name. */
    tool: string;
    features: ToolFeatures;
    /** Feature ids shown in the panel now; no button when all are hidden (unless `always`). */
    ids: readonly string[];
    /** The panel has content that is not a feature. */
    always?: boolean;
    children: Snippet;
  }
  let { t, tool, features, ids, always = false, children }: Props = $props();

  const uid = $props.id();
  const panelId = `advanced-${uid}`;
  const titleId = `${panelId}-title`;

  let version = $state(0);
  $effect(() => features.subscribe(() => version++));
  const any = $derived.by(() => {
    void version;
    return always || ids.some((id) => features.isVisible(id));
  });

  let open = $state(false);
  let trigger: HTMLButtonElement | undefined = $state();
  let panel: HTMLElement | undefined = $state();
  let closer: HTMLButtonElement | undefined = $state();

  async function show() {
    open = true;
    await tick();
    closer?.focus();
  }
  function hide() {
    open = false;
    trigger?.focus();
  }

  // A link in the panel that opens the settings (T44) makes way for them; when they close, the
  // panel is open again and the shell puts the focus back on the link.
  let suspended = false;
  function onRoute() {
    const inSettings = window.location.hash.startsWith('#/settings');
    if (inSettings && open) {
      open = false;
      suspended = true;
    } else if (!inSettings && suspended) {
      suspended = false;
      open = true;
    }
  }

  const FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]';
  const focusable = () =>
    Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
      (el) => !el.matches(':disabled, [tabindex="-1"]') && !el.closest('[hidden]'),
    );

  /** Escape closes; Tab wraps around inside the panel. */
  function onKeyDown(e: KeyboardEvent) {
    if (!open || e.defaultPrevented) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      hide();
      return;
    }
    if (e.key !== 'Tab') return;
    const items = focusable();
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    const wrapTo = e.shiftKey
      ? at <= 0
        ? last
        : undefined
      : at < 0 || at === items.length - 1
        ? first
        : undefined;
    if (!wrapTo) return;
    e.preventDefault();
    wrapTo.focus();
  }

  /** Outside the tool's scrolling view, so scrolling over the panel never scrolls that view. */
  function portal(node: HTMLElement) {
    document.body.append(node);
    return { destroy: () => node.remove() };
  }
</script>

<svelte:window onkeydown={onKeyDown} onhashchange={onRoute} onpopstate={onRoute} />

<div class="advanced">
  {#if any}
    <button
      type="button"
      class="button"
      data-testid="advanced-open"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={panelId}
      bind:this={trigger}
      onclick={show}>{t('advanced.open')}</button
    >
  {/if}
  <div class="overlay" hidden={!open} use:portal>
    <!-- Pointer convenience only: Escape and the close button work from the keyboard. -->
    <div class="backdrop" role="presentation" data-testid="advanced-backdrop" onclick={hide}></div>
    <div
      id={panelId}
      class="panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabindex="-1"
      data-testid="advanced-panel"
      bind:this={panel}
    >
      <div class="head">
        <h2 id={titleId}>{t('advanced.title', { tool })}</h2>
        <button
          type="button"
          class="button"
          data-testid="advanced-close"
          bind:this={closer}
          onclick={hide}>{t('advanced.close')}</button
        >
      </div>
      <div class="body" data-testid="advanced-body">{@render children()}</div>
    </div>
  </div>
</div>

<style>
  .advanced {
    display: flex;
    justify-content: center;
  }
  .button {
    min-height: max(44px, 2.75rem);
    padding: 0.25rem 1rem;
    font: inherit;
    color: var(--shell-text);
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 999px;
    cursor: pointer;
  }
  .button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 15;
  }
  .overlay[hidden] {
    display: none;
  }
  .backdrop {
    position: absolute;
    inset: 0;
    touch-action: none;
    background: color-mix(in srgb, var(--shell-text) 35%, transparent);
  }
  /* Narrow screens: a bottom sheet. */
  .panel {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    max-height: 80dvh;
    display: flex;
    flex-direction: column;
    background: var(--shell-bg);
    color: var(--shell-text);
    border-top: 1px solid var(--shell-border);
    border-radius: 0.75rem 0.75rem 0 0;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    padding: 0.5rem 1rem;
    border-bottom: 1px solid var(--shell-border);
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
  }
  .body {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding: 0.75rem 1rem 1rem;
    text-align: center;
  }
  /* Wide screens (the tab bar's breakpoint): a side panel. */
  @media (min-width: 900px) {
    .panel {
      top: 0;
      left: auto;
      width: 24rem;
      max-width: 100%;
      max-height: none;
      border-top: 0;
      border-left: 1px solid var(--shell-border);
      border-radius: 0;
    }
  }
</style>

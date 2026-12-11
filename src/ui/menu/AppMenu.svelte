<script lang="ts">
  import type { Translate } from '../../core/i18n';

  interface Preset {
    id: string;
    name: string;
  }
  interface Props {
    presets: readonly Preset[];
    /** Current view: `launch`, `all`, or `preset:<id>`. */
    value: string;
    t: Translate;
    onSwitch: (value: string) => void;
    /** Each item below is left out of the menu when its handler is omitted. */
    onPresets?: (() => void) | undefined;
    onBackup?: (() => void) | undefined;
    onSettingsFile?: (() => void) | undefined;
    /** Also needs a fine pointer (SPEC §13 D20). */
    onHandsFree?: (() => void) | undefined;
    onFeedback?: (() => void) | undefined;
    onSettings?: (() => void) | undefined;
  }
  let {
    presets,
    value,
    t,
    onSwitch,
    onPresets,
    onBackup,
    onSettingsFile,
    onHandsFree,
    onFeedback,
    onSettings,
  }: Props = $props();

  let open = $state(false);
  let finePointer = $state(false);
  let root: HTMLElement | undefined = $state();
  let button: HTMLButtonElement | undefined = $state();

  const views = $derived([
    { value: 'launch', testid: 'switch-launch', label: t('menu.launch') },
    { value: 'all', testid: 'switch-all', label: t('shell.launch.allTools') },
    ...presets.map((p) => ({
      value: `preset:${p.id}`,
      testid: `switch-preset-${p.id}`,
      label: p.name,
    })),
  ]);
  const items = $derived(
    [
      { testid: 'open-presets', label: t('presets.open'), run: onPresets },
      { testid: 'open-backup', label: t('backup.open'), run: onBackup },
      { testid: 'open-settings-file', label: t('history.open'), run: onSettingsFile },
      {
        testid: 'open-handsfree',
        label: t('handsfree.open'),
        run: finePointer ? onHandsFree : undefined,
      },
      { testid: 'open-feedback', label: t('core.feedback.open'), run: onFeedback },
      { testid: 'open-settings', label: t('settings.open'), run: onSettings },
    ].filter((item) => item.run !== undefined),
  );

  function toggle() {
    // Asked at each opening, so a mouse plugged in later counts.
    if (!open) finePointer = window.matchMedia?.('(any-pointer: fine)').matches === true;
    open = !open;
  }
  function close() {
    open = false;
  }
  /** Close, give focus back to the menu button, then act (a dialog takes focus from there). */
  function activate(run: () => void) {
    close();
    button?.focus();
    run();
  }
  function onKeyDown(e: KeyboardEvent) {
    if (!open || e.key !== 'Escape') return;
    e.preventDefault();
    // Focus first, then close: the focused item is removed with the menu.
    button?.focus();
    close();
  }
  /** Tabbing out of the menu closes it. A null target (a click elsewhere) is the backdrop's job. */
  function onFocusOut(e: FocusEvent) {
    const next = e.relatedTarget;
    if (next instanceof Node && !root?.contains(next)) close();
  }
</script>

<svelte:window onkeydown={onKeyDown} />

{#if open}
  <!-- Pointer convenience only: Escape and the menu button close the menu from the keyboard. -->
  <div class="backdrop" role="presentation" data-testid="menu-backdrop" onclick={close}></div>
{/if}
<div class="menu" data-app-menu data-open={open} bind:this={root} onfocusout={onFocusOut}>
  <button
    type="button"
    class="toggle"
    data-testid="open-menu"
    aria-expanded={open}
    aria-controls="app-menu-panel"
    aria-label={t('menu.button')}
    title={t('menu.button')}
    bind:this={button}
    onclick={toggle}
  >
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        d="M4 7h16M4 12h16M4 17h16"
      />
    </svg>
  </button>
  <nav
    id="app-menu-panel"
    class="panel"
    data-testid="app-menu"
    aria-label={t('menu.button')}
    hidden={!open}
  >
    {#if open}
      <ul aria-label={t('shell.topbar.presetSwitcher')}>
        {#each views as view (view.value)}
          <li>
            <button
              type="button"
              class="item"
              data-testid={view.testid}
              aria-current={view.value === value ? 'page' : undefined}
              onclick={() => activate(() => onSwitch(view.value))}>{view.label}</button
            >
          </li>
        {/each}
      </ul>
      <ul class="actions">
        {#each items as item (item.testid)}
          <li>
            <button
              type="button"
              class="item"
              data-testid={item.testid}
              onclick={() => item.run && activate(item.run)}>{item.label}</button
            >
          </li>
        {/each}
      </ul>
    {/if}
  </nav>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    /* Inside the top bar's stacking context, under the language switch and the menu. */
    z-index: 0;
    background: color-mix(in srgb, var(--shell-text) 25%, transparent);
  }
  .menu {
    flex: 0 0 auto;
  }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: -2px;
  }
  .toggle {
    position: relative;
    z-index: 1;
    /* px, not rem: the bar stays within 56px at every text size. */
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .panel {
    position: absolute;
    z-index: 1;
    top: 100%;
    right: 0.5rem;
    width: min(20rem, calc(100% - 1rem));
    max-height: calc(100dvh - 100% - 1rem);
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    box-shadow: 0 0.5rem 1.5rem rgb(0 0 0 / 0.25);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0.25rem;
  }
  .actions {
    border-top: 1px solid var(--shell-border);
  }
  .item {
    width: 100%;
    min-height: max(44px, 2.75rem);
    padding: 0.5rem 0.75rem;
    text-align: left;
    overflow-wrap: anywhere;
    background: none;
    border: 0;
    border-left: 3px solid transparent;
  }
  .item[aria-current='page'] {
    border-left-color: var(--shell-accent);
    color: var(--shell-accent);
    font-weight: 600;
  }
</style>

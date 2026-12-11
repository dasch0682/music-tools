<script lang="ts">
  import { untrack } from 'svelte';
  import type { SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import type { DataSpace, StorageApi } from '../../core/storage';
  import DrawerView from './DrawerView.svelte';
  import { DRAWER_GROUPS, drawerNameKey, type DrawerId } from './drawers';
  import { drawerSummary } from './summary';
  import type { Pickers } from './pickers';

  interface Props {
    settings: SettingsApi;
    /**
     * Tools of the current view: the open preset's tools, every tool in All tools, none on the
     * launch screen. With `preset`, it tells the drawers which scopes to offer (SPEC §13 D25).
     */
    tools: readonly { id: string; nameKey: string }[];
    /** Current preset; omitted in "All tools" or on the launch screen. */
    preset?: { id: string; name: string } | undefined;
    /** Shows the data space and the real room left in the storage drawer (SPEC §13 D12). */
    storage?: Pick<StorageApi, 'dataSpace'> | undefined;
    /** Opens the cleanup helper (T29) from the data space section. */
    onCleanup?: (() => void) | undefined;
    /** Storage drawer entries (SPEC §13 D29); each is left out when its handler is omitted. */
    onBackup?: (() => void) | undefined;
    onRestore?: (() => void) | undefined;
    onSettingsFile?: (() => void) | undefined;
    onHistory?: (() => void) | undefined;
    /** Opens the feedback form (T30); no entry when omitted. */
    onFeedback?: (() => void) | undefined;
    /** Presets by id: named when "Use everywhere" would replace their own value. */
    presets?: readonly { id: string; name: string }[];
    t: Translate;
    onClose: () => void;
    /** Choices for settings whose values are not in their definition (`corePickers`). */
    pickers?: Pickers;
    /** Drawer shown; omitted = the home (SPEC §13 D23; the route is the shell's, `route.ts`). */
    drawer?: DrawerId | undefined;
    /** Setting or entry of the drawer to show (T44); omitted = the drawer only. */
    focusId?: string | undefined;
    onDrawer: (id: DrawerId) => void;
    /** Opens the hands-free help of the current tool (Hands-free drawer, pedal mapping link). */
    onHandsFreeHelp?: (() => void) | undefined;
    /** From a drawer back to the home. */
    onBack: () => void;
  }
  let {
    settings,
    tools,
    preset,
    storage,
    onCleanup,
    onBackup,
    onRestore,
    onSettingsFile,
    onHistory,
    onFeedback,
    presets = [],
    t,
    onClose,
    pickers = {},
    drawer,
    focusId,
    onDrawer,
    onHandsFreeHelp,
    onBack,
  }: Props = $props();

  // Bumped on any setting change, so the home summaries re-read the cascade.
  let version = $state(0);
  $effect(() => {
    const bump = () => untrack(() => version++);
    const offs = settings.listDefs().map((d) => settings.subscribe(d, {}, bump));
    return () => offs.forEach((off) => off());
  });
  // Read again each time the home is shown: the data may have changed (cleanup helper).
  let space: DataSpace | undefined = $state.raw();
  $effect(() => {
    void version;
    if (drawer !== undefined) return;
    let live = true;
    void storage?.dataSpace().then(
      (s) => live && (space = s),
      () => undefined,
    );
    return () => {
      live = false;
    };
  });
  const summary = (id: DrawerId) => {
    void version;
    return drawerSummary(id, { settings, t, preset: preset?.id, pickers, space });
  };

  let dialog: HTMLElement | undefined = $state();
  let heading: HTMLElement | undefined = $state();
  /** Drawer shown before (`null` = nothing shown yet): its home row gets the focus back. */
  let last: DrawerId | undefined | null = null;
  $effect(() => {
    const id = drawer;
    untrack(() => {
      // The route can be set again with the same drawer (Back events): keep the focus then.
      if (id === last) return;
      if (id !== undefined) heading?.focus();
      else if (last) dialog?.querySelector<HTMLElement>(`[data-drawer="${last}"]`)?.focus();
      else dialog?.focus();
      last = id;
    });
  });
  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') onClose();
  }
</script>

<div class="backdrop">
  <div
    class="dialog"
    role="dialog"
    aria-modal="true"
    aria-labelledby="settings-title"
    tabindex="-1"
    data-testid="settings-screen"
    bind:this={dialog}
    onkeydown={onKey}
  >
    <header>
      {#if drawer !== undefined}
        <button type="button" data-testid="settings-back" onclick={onBack}
          >{t('settings.back')}</button
        >
      {:else}
        <h2 id="settings-title">{t('settings.title')}</h2>
      {/if}
      <button type="button" class="close" data-testid="settings-close" onclick={onClose}
        >{t('settings.close')}</button
      >
    </header>
    {#if drawer !== undefined}
      <h2 id="settings-title" tabindex="-1" bind:this={heading}>{t(drawerNameKey(drawer))}</h2>
      {#key drawer}
        <DrawerView
          {drawer}
          {focusId}
          {settings}
          {tools}
          {preset}
          {storage}
          {onCleanup}
          {onBackup}
          {onRestore}
          {onSettingsFile}
          {onHistory}
          {onFeedback}
          {onDrawer}
          {onHandsFreeHelp}
          {presets}
          {t}
          {pickers}
        />
      {/key}
    {:else}
      {#each DRAWER_GROUPS as group (group.id)}
        <section aria-labelledby={`settings-group-${group.id}`}>
          <h3 id={`settings-group-${group.id}`}>{t(`settings.group.${group.id}`)}</h3>
          <ul>
            {#each group.drawers as id (id)}
              <li>
                <button type="button" class="row" data-drawer={id} onclick={() => onDrawer(id)}>
                  <span class="name">{t(drawerNameKey(id))}</span>
                  <span class="summary">{summary(id)}</span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 10;
    display: flex;
    justify-content: center;
    align-items: flex-start;
    overflow-y: auto;
    background: color-mix(in srgb, var(--shell-text) 35%, transparent);
    padding: 1rem;
  }
  .dialog {
    width: 100%;
    max-width: 40rem;
    background: var(--shell-surface);
    color: var(--shell-text);
    border: 1px solid var(--shell-border);
    border-radius: 0.75rem;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .dialog:focus-visible,
  h2:focus-visible {
    outline: 2px solid var(--shell-accent);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }
  .close {
    margin-left: auto;
  }
  h2 {
    margin: 0;
    font-size: 1.25rem;
  }
  h3 {
    margin: 0 0 0.35rem;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  button {
    min-height: 44px;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
    max-width: 100%;
    cursor: pointer;
  }
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .row {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    width: 100%;
    padding: 0.35rem 0.6rem;
    text-align: left;
  }
  .name {
    font-weight: 600;
  }
  .summary {
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
</style>

<script lang="ts">
  import { tick } from 'svelte';
  import type { SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import { APP_VERSION } from '../../core/schema/version';
  import StorageEntries from './StorageEntries.svelte';
  import SettingsPanel from './SettingsPanel.svelte';
  import HandsFreeRow from './HandsFreeRow.svelte';
  import { isListed } from './select';
  import { focusTarget } from './route';
  import { UNITS, type DrawerId } from './drawers';
  import { drawerRows, drawerScope, hasScope, isToolDrawer, scopeTarget } from './scope';
  import type { Pickers } from './pickers';

  interface Props {
    drawer: DrawerId;
    settings: SettingsApi;
    /** The tools shown (All tools, SPEC §13 D31). */
    tools: readonly { id: string; nameKey: string }[];
    /** Storage drawer entries (SPEC §13 D29): settings file and history. */
    onSettingsFile?: (() => void) | undefined;
    onHistory?: (() => void) | undefined;
    /** Opens another drawer (links from a tool drawer to Notes and tuning / Hands-free). */
    onDrawer?: ((id: DrawerId) => void) | undefined;
    /** Opens the hands-free help of the current tool (pedal key mapping); no link when omitted. */
    onHandsFreeHelp?: (() => void) | undefined;
    /** Memories (presets) by id: named in the "Use everywhere" confirmation. */
    presets?: readonly { id: string; name: string }[];
    t: Translate;
    pickers: Pickers;
    /** Setting or entry to show, from the route (`#/settings/<drawer>/<id>`, T44). */
    focusId?: string | undefined;
  }
  let {
    drawer,
    settings,
    tools,
    onSettingsFile,
    onHistory,
    onDrawer,
    onHandsFreeHelp,
    presets = [],
    t,
    pickers,
    focusId,
  }: Props = $props();

  // A route with an id: scroll to the row (or entry), highlight it and focus its control. Nothing
  // happens when it is not shown at the current scope: the drawer opens alone (T44).
  $effect(() => {
    const id = focusId;
    if (id === undefined) return;
    let live = true;
    let stopReveal: (() => void) | undefined;
    void tick().then(() => {
      if (!live) return;
      const nodes = document.querySelectorAll<HTMLElement>('[data-setting], [data-entry]');
      const shown = [...nodes].map((n) => n.dataset.setting ?? n.dataset.entry ?? '');
      document.querySelectorAll('[data-target]').forEach((n) => n.removeAttribute('data-target'));
      const found = focusTarget(id, shown);
      const node = [...nodes].find((n) => (n.dataset.setting ?? n.dataset.entry) === found);
      if (!node) return;
      const control = node.dataset.entry
        ? node
        : node.querySelector<HTMLElement>('input:not([type="range"]), select, button');
      if (node.dataset.setting) {
        node.setAttribute('data-target', 'true');
        node.setAttribute('aria-current', 'location');
      }
      const reveal = () => node.scrollIntoView?.({ block: 'center' });
      reveal();
      control?.focus({ preventScroll: true });
      // Content above the row can still arrive (the data space is read asynchronously): keep the
      // row in view until the user moves the page themselves, or for a short while.
      const dialog = node.closest('[role="dialog"]');
      if (!dialog || typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(reveal);
      observer.observe(dialog);
      const stop = () => {
        observer.disconnect();
        for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
          window.removeEventListener(e, stop, true);
      };
      for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown'])
        window.addEventListener(e, stop, { capture: true, once: true });
      stopReveal = stop;
      setTimeout(stop, 1500);
    });
    return () => {
      live = false;
      stopReveal?.();
    };
  });

  // One scope per drawer since D31: a tool drawer writes All tools, a common drawer the whole app.
  const choice = $derived(drawerScope(drawer, tools.length > 0));
  const target = $derived(scopeTarget(drawer, choice));
  const rows = $derived(
    drawerRows(
      drawer,
      choice,
      settings.listDefs().filter((d) => isListed(d, pickers)),
    ),
  );
  const hint = $derived(
    choice === 'all'
      ? 'settings.hint.toolInAll'
      : isToolDrawer(drawer)
        ? 'settings.hint.toolApp'
        : 'settings.hint.app',
  );
  const theTool = (id: string) => {
    const key = `settings.the.${id}`;
    const text = t(key);
    return text === key ? t(tools.find((x) => x.id === id)?.nameKey ?? key) : text;
  };
  const appWideNote = $derived(t('settings.appWide'));
</script>

{#if hasScope(drawer)}
  <p class="hint" data-testid="settings-hint">{t(hint)}</p>
{:else}
  <p class="hint" data-testid="settings-app-wide">{appWideNote}</p>
{/if}

{#if drawer === 'handsfree'}
  <p class="intro" data-testid="handsfree-intro">{t('handsfree.drawer.intro')}</p>
{/if}

{#if drawer === 'help'}
  <p class="version">
    <span>{t('settings.version')}</span>
    <span data-testid="app-version">{APP_VERSION}</span>
  </p>
{:else}
  {#key choice}
    {#if isToolDrawer(drawer)}
      {#if rows.own.length > 0}
        <section data-testid="drawer-own">
          <h3>{t('settings.section.settings')}</h3>
          <SettingsPanel
            {settings}
            defs={rows.own}
            {target}
            {presets}
            {tools}
            {onDrawer}
            {t}
            {pickers}
            units={UNITS}
          />
        </section>
      {/if}
      {#if rows.music.length > 0}
        <section data-testid="drawer-music">
          <h3>{t('settings.drawer.music')}</h3>
          <p class="only" data-testid="settings-only-here-music">
            <span>{t('settings.onlyHere', { tool: theTool(drawer) })}</span>
            <button type="button" onclick={() => onDrawer?.('music')}
              >{t('settings.drawer.music')}</button
            >
          </p>
          <SettingsPanel
            {settings}
            defs={rows.music}
            {target}
            {presets}
            {tools}
            {onDrawer}
            {t}
            {pickers}
          />
        </section>
      {/if}
      {#if rows.handsfree.length > 0 && target.kind === 'tool'}
        <HandsFreeRow
          {settings}
          defs={rows.handsfree}
          {target}
          toolName={t(tools.find((x) => x.id === drawer)?.nameKey ?? `${drawer}.name`)}
          {presets}
          {tools}
          {onDrawer}
          {t}
          {pickers}
        />
      {/if}
      {#each rows.links as link (link)}
        <p class="link">
          <span>{t(`settings.shared.${link}`)}</span>
          <button
            type="button"
            data-testid={`settings-link-${link}`}
            onclick={() => onDrawer?.(link)}>{t(`settings.drawer.${link}`)}</button
          >
        </p>
      {/each}
      {#if rows.features.length > 0}
        <section data-testid="drawer-features">
          <h3>{t('settings.section.visibility')}</h3>
          <p class="hint" data-testid="settings-visibility-intro">
            {t('settings.visibility.intro')}
          </p>
          <SettingsPanel
            {settings}
            defs={rows.features}
            {target}
            {presets}
            {tools}
            {onDrawer}
            {t}
            {pickers}
          />
        </section>
      {/if}
    {:else if rows.own.length > 0 || rows.appWide.length === 0}
      <SettingsPanel
        {settings}
        defs={rows.own}
        {target}
        {presets}
        {tools}
        {onDrawer}
        {t}
        {pickers}
        units={UNITS}
      />
    {/if}
    {#if !isToolDrawer(drawer) && rows.appWide.length > 0}
      <SettingsPanel
        {settings}
        {presets}
        defs={rows.appWide}
        target={{ kind: 'app' }}
        {t}
        {pickers}
        units={UNITS}
        note={hasScope(drawer) ? appWideNote : undefined}
      />
    {/if}
  {/key}
  {#if drawer === 'storage'}
    <StorageEntries {t} {onSettingsFile} {onHistory} />
  {/if}
  {#if drawer === 'handsfree'}
    {#if onHandsFreeHelp}
      <button
        type="button"
        class="pedal-link"
        data-testid="handsfree-pedal-link"
        onclick={onHandsFreeHelp}>{t('handsfree.drawer.pedalLink')}</button
      >
    {/if}
    <p class="hint" data-testid="handsfree-footer-devices">{t('handsfree.drawer.footerDevices')}</p>
    <p class="hint" data-testid="handsfree-footer-tool">{t('handsfree.drawer.footerTool')}</p>
  {/if}
{/if}

<style>
  .intro {
    margin: 0;
  }
  .pedal-link {
    font: inherit;
    color: inherit;
    cursor: pointer;
    align-self: flex-start;
    min-height: max(44px, 2.75rem);
    padding: 0.5rem 0.75rem;
    background: none;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .pedal-link:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
  button {
    min-height: 44px;
    min-width: 44px;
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
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  h3 {
    margin: 0;
    font-size: 1rem;
  }
  .hint {
    margin: 0;
    color: var(--shell-muted);
    font-size: 0.875rem;
  }
  .only {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0 0 0.35rem;
    font-size: 0.875rem;
    color: var(--shell-muted);
  }
  .only button {
    min-height: 44px;
    min-width: 44px;
    font: inherit;
    color: inherit;
    background: var(--shell-surface);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
  }
  .link {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-size: 0.875rem;
  }
  .version {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    margin: 0;
  }
</style>

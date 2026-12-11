<script lang="ts">
  import { untrack } from 'svelte';
  import type { SettingDef, SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import SettingsPanel from './SettingsPanel.svelte';
  import type { DrawerId } from './drawers';
  import type { Pickers } from './pickers';
  import { targetScope, type SettingsTarget } from './select';

  /**
   * The tool drawer's single "Hands-free" row (SPEC §13 D28, T42): "Same as everywhere" or "Set
   * for this tool", with a button that opens the three switches at tool level for the drawer's
   * scope (`target`, never the whole app).
   */
  interface Props {
    settings: SettingsApi;
    /** The three hands-free switches. */
    defs: readonly SettingDef[];
    /** Tool level at the drawer's scope: `{ tool }` or `{ preset, tool }`. */
    target: Extract<SettingsTarget, { kind: 'tool' }>;
    toolName: string;
    presetName?: string | undefined;
    presets?: readonly { id: string; name: string }[];
    tools: readonly { id: string; nameKey: string }[];
    onDrawer?: ((id: DrawerId) => void) | undefined;
    t: Translate;
    pickers: Pickers;
  }
  let {
    settings,
    defs,
    target,
    toolName,
    presetName,
    presets = [],
    tools,
    onDrawer,
    t,
    pickers,
  }: Props = $props();

  let version = $state(0);
  $effect(() => {
    const scope = targetScope(target);
    const bump = () => untrack(() => version++);
    const offs = defs.map((d) => settings.subscribe(d, scope, bump));
    return () => offs.forEach((off) => off());
  });
  /** A tool-level value exists in this exact slot (not just inherited from a wider level). */
  const own = $derived.by(() => {
    void version;
    const ids = new Set(defs.map((d) => d.id));
    return settings
      .entries({ level: 'tool' })
      .some(
        (e) => ids.has(e.id) && e.scope.tool === target.tool && e.scope.preset === target.preset,
      );
  });
  let open = $state(false);
</script>

<section data-testid="drawer-handsfree">
  <h3>{t('settings.drawer.handsfree')}</h3>
  <p class="status" data-testid="handsfree-row-status" data-own={own}>
    {own ? t('handsfree.row.thisTool') : t('handsfree.row.everywhere')}
  </p>
  <button
    type="button"
    class="open"
    data-testid="handsfree-row-open"
    aria-expanded={open}
    onclick={() => (open = !open)}>{t('handsfree.row.open', { tool: toolName })}</button
  >
  {#if open}
    <SettingsPanel
      {settings}
      {defs}
      {target}
      {presetName}
      {presets}
      {tools}
      {onDrawer}
      {t}
      {pickers}
    />
  {/if}
</section>

<style>
  .status {
    margin: 0 0 0.5rem;
  }
  .open {
    font: inherit;
    color: inherit;
    cursor: pointer;
    min-height: max(44px, 2.75rem);
    padding: 0.5rem 0.75rem;
    margin-bottom: 0.5rem;
    background: none;
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
  }
  .open:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 2px;
  }
</style>

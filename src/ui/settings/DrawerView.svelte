<script lang="ts">
  import type { SettingsApi } from '../../core/settings';
  import type { Translate } from '../../core/i18n';
  import type { StorageApi } from '../../core/storage';
  import { APP_VERSION } from '../../core/schema/version';
  import { DataSpace } from '../storage';
  import SettingsPanel from './SettingsPanel.svelte';
  import { defsForTarget, type SettingsTarget } from './select';
  import { TOOL_DRAWERS, UNITS, defsForDrawer, isFeatureSetting, type DrawerId } from './drawers';
  import type { Pickers } from './pickers';

  interface Props {
    drawer: DrawerId;
    settings: SettingsApi;
    tools: readonly { id: string; nameKey: string }[];
    toolIds: readonly string[];
    preset?: { id: string; name: string } | undefined;
    initialTool?: string | undefined;
    storage?: Pick<StorageApi, 'dataSpace'> | undefined;
    onCleanup?: (() => void) | undefined;
    onFeedback?: (() => void) | undefined;
    t: Translate;
    pickers: Pickers;
  }
  let {
    drawer,
    settings,
    tools,
    toolIds,
    preset,
    initialTool,
    storage,
    onCleanup,
    onFeedback,
    t,
    pickers,
  }: Props = $props();

  const targetFor = (value: string): SettingsTarget => {
    if (value === 'preset' && preset) return { kind: 'preset', preset: preset.id };
    if (value.startsWith('tool:')) {
      const tool = value.slice(5);
      return preset ? { kind: 'tool', tool, preset: preset.id } : { kind: 'tool', tool };
    }
    return { kind: 'app' };
  };
  const defsFor = (value: string) =>
    defsForDrawer(defsForTarget(settings.listDefs(), targetFor(value), toolIds, pickers), drawer);

  // Picker value: `app`, `preset`, or `tool:<id>`. The tool on screen comes first when this
  // drawer has something to set for it; else the whole app.
  // svelte-ignore state_referenced_locally
  let choice = $state(
    initialTool !== undefined &&
      tools.some((tool) => tool.id === initialTool) &&
      defsFor(`tool:${initialTool}`).length > 0
      ? `tool:${initialTool}`
      : 'app',
  );
  const target = $derived(targetFor(choice));
  const defs = $derived(defsFor(choice));
  const own = $derived(defs.filter((d) => !isFeatureSetting(d.id)));
  const switches = $derived(defs.filter((d) => isFeatureSetting(d.id)));
</script>

{#if drawer === 'help'}
  {#if onFeedback}
    <button type="button" class="feedback" data-testid="settings-feedback" onclick={onFeedback}>
      {t('core.feedback.open')}
    </button>
  {/if}
  <p class="version">
    <span>{t('settings.version')}</span>
    <span data-testid="app-version">{APP_VERSION}</span>
  </p>
{:else}
  <label class="target">
    <span>{t('settings.target')}</span>
    <select data-testid="settings-target" bind:value={choice}>
      <option value="app">{t('settings.target.app')}</option>
      {#if preset}
        <option value="preset">{t('settings.target.preset', { name: preset.name })}</option>
      {/if}
      {#each tools as tool (tool.id)}
        <option value={`tool:${tool.id}`}>{t(tool.nameKey)}</option>
      {/each}
    </select>
  </label>
  <p class="hint">
    {t(
      target.kind === 'app'
        ? 'settings.hint.app'
        : target.kind === 'preset'
          ? 'settings.hint.preset'
          : preset
            ? 'settings.hint.toolInPreset'
            : 'settings.hint.toolInAll',
    )}
  </p>
  {#if drawer === 'storage' && storage && target.kind === 'app'}
    <DataSpace {storage} {settings} {t} {onCleanup} />
  {/if}
  {#key choice}
    {#if TOOL_DRAWERS.includes(drawer) && defs.length > 0}
      {#if own.length > 0}
        <section data-testid="drawer-own">
          <h3>{t('settings.section.settings')}</h3>
          <SettingsPanel {settings} defs={own} {target} {t} {pickers} units={UNITS} />
        </section>
      {/if}
      {#if switches.length > 0}
        <section data-testid="drawer-features">
          <h3>{t('settings.section.visibility')}</h3>
          <SettingsPanel {settings} defs={switches} {target} {t} {pickers} />
        </section>
      {/if}
    {:else}
      <SettingsPanel {settings} {defs} {target} {t} {pickers} units={UNITS} />
    {/if}
  {/key}
{/if}

<style>
  .target {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  select,
  button {
    min-height: 2.75rem;
    font: inherit;
    color: inherit;
    background: var(--shell-bg);
    border: 1px solid var(--shell-border);
    border-radius: 0.5rem;
    padding: 0 0.6rem;
    max-width: 100%;
  }
  button {
    cursor: pointer;
  }
  select:focus-visible,
  button:focus-visible {
    outline: 2px solid var(--shell-accent);
    outline-offset: 1px;
  }
  .feedback {
    align-self: flex-start;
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
  .version {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem;
    margin: 0;
  }
</style>
